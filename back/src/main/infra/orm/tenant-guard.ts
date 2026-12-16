import { Prisma } from '../../../generated/client'
import type {
  TenantContextInterface,
  TenantStore,
} from '../../types/utils/tenant-context'
import { TenantScopeMissingError } from '../../utils/tenant-errors'

// Modèles rattachés à un service : portent serviceId ET establishmentId.
export const SERVICE_MODELS: readonly string[] = [
  'PathwayTemplate',
  'SlotTemplate',
  'Pathway',
  'Slot',
  'Appointment',
  'AppointmentPatient',
  'Thematic',
  'SubThematic',
  'SubThematicThematic',
  'DiagnosticEducatifTemplate',
  'DiagnosticEducatif',
  'Competence',
  'LetterTemplate',
  'PatientLetter',
  'Correspondent',
  'PatientCorrespondent',
  'EnrollmentIssue',
  'PatientPathwayPriority',
  'ForbiddenWeek',
  'PlanningCycle',
  'Task',
  'TaskAssignee',
  'TaskSoignant',
  'Notification',
  'SlotTemplateSoignant',
  'SlotSoignant',
  'SoignantThematic',
  'PatientServiceFile',
  'PatientAccessLog',
  'ServiceFieldCategory',
  'ServiceFieldDefinition',
  'ServiceFieldChoice',
  // Modèles de service depuis la migration `soignants_salles_par_service`.
  'Soignant',
  'Location',
  'IndicatorSet',
  'Indicator',
  'IndicatorAnswer',
  'PdfDesign',
  'PdfAsset',
  'ServiceRoleDef',
  'LegacyAppointment',
  'PatientDocument',
]

// Modèles rattachés à un établissement : portent establishmentId.
export const ESTABLISHMENT_MODELS: readonly string[] = [
  'Patient',
  'Service',
  'EstablishmentMembership',
  'ServiceMembership',
  'ActivityLog',
]

// Opérations permises sous superadmin sur les modèles de tenant : tout couple absent est refusé.
// Le super-admin compte, il ne lit pas, d'où l'absence de `Patient.findMany`.
// Un `include` vers `User`/`Establishment` reste refusé (assertNoGlobalBridgeUnderSuperAdmin) :
// faire deux requêtes et joindre en mémoire plutôt que d'ajouter une entrée ici. Les modèles globaux
// ont leur propre table, SUPERADMIN_GLOBAL_OPERATIONS.
export const SUPERADMIN_OPERATIONS: Readonly<
  Record<string, readonly string[]>
> = {
  Service: ['count', 'findMany'],
  EstablishmentMembership: ['count', 'findMany', 'create'],
  ServiceMembership: ['count', 'findMany'],
  Patient: ['count'],
  ActivityLog: ['findMany', 'count'],
  // Journal d'audit, jamais le dossier : la réponse ne porte que `patientId`. `count` sert la
  // pagination de `GET /super-admin/access-log` ; sans lui la route répond 500.
  PatientAccessLog: ['findMany', 'count'],
}

// Liste blanche des écritures imbriquées (parent → champ → enfant) : une relation absente est refusée.
// Non exhaustive par construction ; tenant-guard-schema.test.ts vérifie seulement que chaque entrée
// existe encore au schéma.
export const NESTED_RELATIONS: Record<string, Record<string, string>> = {
  Task: { assignees: 'TaskAssignee', soignants: 'TaskSoignant' },
  Appointment: { appointmentPatients: 'AppointmentPatient' },
  Pathway: { slots: 'Slot' },
  PathwayTemplate: { slotTemplates: 'SlotTemplate' },
  SlotTemplate: { soignantLinks: 'SlotTemplateSoignant' },
  Slot: { appointments: 'Appointment', soignantLinks: 'SlotSoignant' },
  Thematic: {
    soignantLinks: 'SoignantThematic',
    subThematicLinks: 'SubThematicThematic',
  },
  SubThematic: { thematicLinks: 'SubThematicThematic' },
  Soignant: {
    slotTemplateLinks: 'SlotTemplateSoignant',
    thematicLinks: 'SoignantThematic',
  },
  EstablishmentMembership: { serviceMemberships: 'ServiceMembership' },
  Patient: {
    appointmentPatients: 'AppointmentPatient',
    serviceFiles: 'PatientServiceFile',
  },
  ServiceFieldDefinition: { choices: 'ServiceFieldChoice' },
  IndicatorSet: { indicators: 'Indicator' },
}

// Relations d'un modèle global vers du tenant. Sans contexte, un include dessus n'est permis que sur
// findUnique(OrThrow) : borne faible, une seule ligne parente ne garantit pas un seul tenant. Sous
// tenant et superadmin, assertNoGlobalToManyBridge les refuse quelle que soit l'opération.
// Échoue ouvert : tenant-guard-schema.test.ts impose que toute relation globale menant à du tenant
// figure ici.
export const GLOBAL_TENANT_RELATIONS: Record<string, readonly string[]> = {
  User: ['establishmentMemberships'],
  Establishment: ['services', 'memberships', 'patients'],
  PatientAccount: ['patient'],
}

// Cardinalité d'une relation : une relation qui repart d'un modèle global vers plusieurs lignes
// n'est bornée par aucun tenant (voir assertNoGlobalToManyBridge). Tenue dans les deux sens par
// tenant-guard-schema.test.ts.
export type ModelRelation = { readonly model: string; readonly list: boolean }
const one = (model: string): ModelRelation => ({ model, list: false })
const many = (model: string): ModelRelation => ({ model, list: true })

// Relations de tous les modèles du schéma, liste blanche exhaustive : un include sur une relation
// absente est refusé. Écrite à la main plutôt que dérivée du schéma (le client Prisma n'expose pas
// de métadonnées de relations, voir decisions-etape-1.md R12) ; tenant-guard-schema.test.ts
// rougit à toute divergence. Une relation d'un modèle d'établissement vers un modèle de service
// exige un filtre `serviceId` (assertNestedInclude).
export const MODEL_RELATIONS: Record<string, Record<string, ModelRelation>> = {
  // Modèles globaux.
  User: {
    establishmentMemberships: many('EstablishmentMembership'),
    accessLinks: many('AccessLink'),
    superAdminAccessGrants: many('SuperAdminAccessGrant'),
  },
  Establishment: {
    services: many('Service'),
    memberships: many('EstablishmentMembership'),
    patients: many('Patient'),
    superAdminAccessGrants: many('SuperAdminAccessGrant'),
  },
  // Globaux eux aussi, sans relation vers du tenant.
  AccessLink: {
    user: one('User'),
  },
  SuperAdminAccessGrant: {
    user: one('User'),
    establishment: one('Establishment'),
  },
  // Espace patient : le compte mène à un seul dossier, le journal à un seul compte.
  PatientAccount: {
    patient: one('Patient'),
    owner: one('PatientAccount'),
    caregivers: many('PatientAccount'),
    logs: many('PatientPortalLog'),
    pushSubscriptions: many('PatientPushSubscription'),
  },
  PatientPortalLog: {
    account: one('PatientAccount'),
  },
  PatientPushSubscription: {
    account: one('PatientAccount'),
  },
  // Modèles d'établissement.
  Patient: {
    establishment: one('Establishment'),
    appointmentPatients: many('AppointmentPatient'),
    pathwayPriorities: many('PatientPathwayPriority'),
    serviceFiles: many('PatientServiceFile'),
    accessLogs: many('PatientAccessLog'),
    portalAccount: one('PatientAccount'),
    documents: many('PatientDocument'),
  },
  Service: {
    establishment: one('Establishment'),
    memberships: many('ServiceMembership'),
    patientServiceFiles: many('PatientServiceFile'),
    accessLogs: many('PatientAccessLog'),
    fieldDefinitions: many('ServiceFieldDefinition'),
    fieldCategories: many('ServiceFieldCategory'),
    indicatorSets: many('IndicatorSet'),
    pdfDesigns: many('PdfDesign'),
    pdfAssets: many('PdfAsset'),
    roles: many('ServiceRoleDef'),
  },
  EstablishmentMembership: {
    user: one('User'),
    establishment: one('Establishment'),
    serviceMemberships: many('ServiceMembership'),
  },
  ServiceMembership: {
    establishmentMembership: one('EstablishmentMembership'),
    service: one('Service'),
    roleDef: one('ServiceRoleDef'),
  },
  ServiceRoleDef: {
    service: one('Service'),
    memberships: many('ServiceMembership'),
    defaultOfSoignants: many('Soignant'),
  },
  // `ActivityLog` ne déclare aucune relation dans le schéma : tout include y est donc refusé.
  ActivityLog: {},
  // Modèles de service.
  PathwayTemplate: {
    pathways: many('Pathway'),
    slotTemplates: many('SlotTemplate'),
  },
  SlotTemplate: {
    soignantLinks: many('SlotTemplateSoignant'),
    template: one('PathwayTemplate'),
    location: one('Location'),
    thematic: one('Thematic'),
    slots: many('Slot'),
  },
  Pathway: {
    template: one('PathwayTemplate'),
    slots: many('Slot'),
    patientPriorities: many('PatientPathwayPriority'),
  },
  Slot: {
    appointments: many('Appointment'),
    pathway: one('Pathway'),
    soignantLinks: many('SlotSoignant'),
    step: one('SlotTemplate'),
    location: one('Location'),
    thematic: one('Thematic'),
  },
  Appointment: {
    appointmentPatients: many('AppointmentPatient'),
    slot: one('Slot'),
    subThematic: one('SubThematic'),
  },
  AppointmentPatient: {
    appointment: one('Appointment'),
    patient: one('Patient'),
  },
  Thematic: {
    soignantLinks: many('SoignantThematic'),
    subThematicLinks: many('SubThematicThematic'),
    slotTemplates: many('SlotTemplate'),
    slots: many('Slot'),
  },
  SubThematic: {
    thematicLinks: many('SubThematicThematic'),
    appointments: many('Appointment'),
  },
  SubThematicThematic: {
    subThematic: one('SubThematic'),
    thematic: one('Thematic'),
  },
  DiagnosticEducatifTemplate: {
    diagnostics: many('DiagnosticEducatif'),
  },
  Competence: {},
  LetterTemplate: {},
  Correspondent: {
    patients: many('PatientCorrespondent'),
  },
  PatientCorrespondent: {
    correspondent: one('Correspondent'),
    serviceFile: one('PatientServiceFile'),
  },
  PatientLetter: {
    serviceFile: one('PatientServiceFile'),
  },
  DiagnosticEducatif: {
    template: one('DiagnosticEducatifTemplate'),
    serviceFile: one('PatientServiceFile'),
  },
  EnrollmentIssue: {
    serviceFile: one('PatientServiceFile'),
  },
  PatientPathwayPriority: {
    patient: one('Patient'),
    pathway: one('Pathway'),
  },
  // `ForbiddenWeek` et `PlanningCycle` ne déclarent aucune relation dans le schéma.
  ForbiddenWeek: {},
  PlanningCycle: {},
  Task: {
    assignees: many('TaskAssignee'),
    soignants: many('TaskSoignant'),
  },
  TaskAssignee: { task: one('Task') },
  TaskSoignant: { task: one('Task'), soignant: one('Soignant') },
  // `Notification` ne déclare aucune relation dans le schéma.
  Notification: {},
  LegacyAppointment: {},
  Soignant: {
    slotTemplateLinks: many('SlotTemplateSoignant'),
    slotLinks: many('SlotSoignant'),
    thematicLinks: many('SoignantThematic'),
    taskTags: many('TaskSoignant'),
    defaultRole: one('ServiceRoleDef'),
  },
  PdfDesign: {
    service: one('Service'),
  },
  PdfAsset: {
    service: one('Service'),
  },
  PatientDocument: {
    patient: one('Patient'),
  },
  // Global, et sans aucune relation.
  PdfDesignPreset: {},
  DiagnosticEducatifPreset: {},
  Location: {
    slotTemplates: many('SlotTemplate'),
    slots: many('Slot'),
  },
  SlotTemplateSoignant: {
    slotTemplate: one('SlotTemplate'),
    soignant: one('Soignant'),
  },
  SlotSoignant: {
    slot: one('Slot'),
    soignant: one('Soignant'),
  },
  SoignantThematic: {
    soignant: one('Soignant'),
    thematic: one('Thematic'),
  },
  PatientServiceFile: {
    patient: one('Patient'),
    service: one('Service'),
    diagnostics: many('DiagnosticEducatif'),
    enrollmentIssues: many('EnrollmentIssue'),
    letters: many('PatientLetter'),
    correspondents: many('PatientCorrespondent'),
  },
  PatientAccessLog: {
    patient: one('Patient'),
    service: one('Service'),
  },
  ServiceFieldCategory: {
    service: one('Service'),
    fields: many('ServiceFieldDefinition'),
  },
  ServiceFieldDefinition: {
    service: one('Service'),
    category: one('ServiceFieldCategory'),
    choices: many('ServiceFieldChoice'),
  },
  ServiceFieldChoice: {
    field: one('ServiceFieldDefinition'),
  },
  IndicatorSet: {
    service: one('Service'),
    indicators: many('Indicator'),
  },
  Indicator: {
    set: one('IndicatorSet'),
    parent: one('Indicator'),
    children: many('Indicator'),
    answers: many('IndicatorAnswer'),
  },
  IndicatorAnswer: {
    indicator: one('Indicator'),
  },
}

const UNIQUE_READ_OPERATIONS = new Set(['findUnique', 'findUniqueOrThrow'])

const READ_OPERATIONS = new Set([
  'findMany',
  'findFirst',
  'findFirstOrThrow',
  'findUnique',
  'findUniqueOrThrow',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'delete',
  'deleteMany',
  'upsert',
  'count',
  'aggregate',
  'groupBy',
])
const WRITE_OPERATIONS = new Set([
  'create',
  'createMany',
  'createManyAndReturn',
  'upsert',
])
// Sous-ensemble des opérations de lecture dont le `data` peut déplacer une ligne d'un tenant à
// l'autre (voir assertNoTenantMove). Le `update` d'un upsert est traité séparément : sa clé
// (args.update) ne coïncide pas avec args.data.
const UPDATE_OPERATIONS = new Set([
  'update',
  'updateMany',
  'updateManyAndReturn',
])

// Opérations permises sous superadmin sur les modèles globaux : un modèle global ne passe jamais par
// SUPERADMIN_OPERATIONS, sans cette table `Establishment.deleteMany({})` passait. Couple absent ou
// modèle absent : refusé, lecture comprise. Les écritures imbriquées restent refusées
// (NESTED_RELATIONS n'a aucune entrée globale).
// Pas d'`upsert` sur `User` (une adresse connue ne doit être ni écrasée ni distinguable), pas de
// `delete` sur `SuperAdminAccessGrant` (révoquer pose `revokedAt`, la trace doit rester).
const LECTURES_GLOBALES_SANS_MUTATION: readonly string[] = [
  'findMany',
  'findFirst',
  'findFirstOrThrow',
  'findUnique',
  'findUniqueOrThrow',
  'count',
  'aggregate',
  'groupBy',
]

export const SUPERADMIN_GLOBAL_OPERATIONS: Readonly<
  Record<string, readonly string[]>
> = {
  User: [...LECTURES_GLOBALES_SANS_MUTATION, 'create', 'delete'],
  Establishment: [...LECTURES_GLOBALES_SANS_MUTATION, 'create', 'update'],
  AccessLink: [...LECTURES_GLOBALES_SANS_MUTATION, 'create', 'updateMany'],
  SuperAdminAccessGrant: [
    ...LECTURES_GLOBALES_SANS_MUTATION,
    'create',
    'update',
  ],
  // Un modèle s'archive au lieu d'être supprimé (le seed le recrée par `upsert` à id stable).
  PdfDesignPreset: [...LECTURES_GLOBALES_SANS_MUTATION, 'create', 'update'],
  // Bibliotheque des diagnostics educatifs : archivee, jamais supprimee.
  DiagnosticEducatifPreset: [
    ...LECTURES_GLOBALES_SANS_MUTATION,
    'create',
    'update',
  ],
}

// Opérations permises sans contexte (`/auth`, `/me`, `/super-admin` hors runAsSuperAdmin) sur
// les modèles globaux. Liste établie en instrumentant la suite e2e. Chaque entrée porte la route qui
// la justifie ; une entrée sans route est à supprimer.
// Limites connues : une lecture à une ligne peut encore inclure du tenant (UserRepository.findByID en
// a besoin), les écritures imbriquées n'y sont pas vérifiées, et rien ne borne les colonnes écrites
// (`User.update` peut poser `isSuperAdmin` si un appelant le transmet).
export const NO_CONTEXT_GLOBAL_OPERATIONS: Readonly<
  Record<string, readonly string[]>
> = {
  User: [
    // `AccessGrantRepository.findForUser` (sign-in, `/me`, refresh) ; `findNotificationPrefs`.
    'findUnique',
    // `UserRepository.findByID`/`findIdentity`/`findByEmail` : toute requête authentifiée, auth, `/me`,
    // `/super-admin/users`, `/super-admin/establishments`.
    'findUniqueOrThrow',
    // `recordLogin`, `updatePassword`, `updateProfile`, `setNotificationPrefs`.
    'update',
  ],
  Establishment: [
    // `findAll` et `findManyByIds` (noms joints en mémoire).
    'findMany',
    // `EstablishmentRepository.findByIdOrThrow` : `GET /super-admin/establishments/:id` et
    // `POST /super-admin/grants` (vérification de l'établissement visé avant d'écrire l'octroi).
    'findUniqueOrThrow',
  ],
  AccessLink: [
    // `AccessLinkRepository.findByTokenHashWithUser` : `POST /auth/access-link/consume`.
    'findUnique',
    // `AccessLinkDomain.issue` hors `runAsSuperAdmin` : réémission, mot de passe oublié.
    'create',
    // `AccessLinkRepository.invalidateActiveForUser` (réémission, même route que `create`) et
    // `.consumeIfActive` (`POST /auth/access-link/consume`, marque `usedAt` sous condition).
    'updateMany',
  ],
  // Connexion à l'espace patient (`/patient/auth/*`) et garde de session patient : le compte se
  // retrouve par empreinte de jeton ou par id de session, avant tout contexte. `create` : un proche
  // invité par le patient (`POST /patient/proches`).
  PatientAccount: ['findUnique', 'findMany', 'update', 'updateMany', 'create'],
  // `PatientSpaceRepository.log` : connexions et actions du patient, sous la garde patient.
  PatientPortalLog: ['create'],
  // Abonnements push du patient connecté : enregistrer un appareil, l'oublier.
  PatientPushSubscription: ['upsert', 'deleteMany'],
  // Absent à dessein : ses emplois tournent tous sous runAsSuperAdmin ou sous un contexte tenant.
}

// Verbes Prisma d'écriture imbriquée : la présence de l'un d'eux dans la valeur d'un champ
// signale une relation à vérifier plutôt qu'une simple colonne scalaire.
const WRITE_VERBS = [
  'create',
  'createMany',
  'connectOrCreate',
  'connect',
  'set',
  'update',
  'updateMany',
  'upsert',
  'delete',
  'deleteMany',
  'disconnect',
]

type Family = 'service' | 'establishment' | 'global'

const familyOf = (model: string): Family => {
  if (SERVICE_MODELS.includes(model)) {
    return 'service'
  }
  if (ESTABLISHMENT_MODELS.includes(model)) {
    return 'establishment'
  }
  return 'global'
}

type Dict = Record<string, unknown>
// Une `Date` ou un tampon d'octets n'est jamais un dictionnaire d'arguments : `Bytes` porte une
// méthode `set`, qui serait prise pour une écriture imbriquée.
const isDict = (value: unknown): value is Dict =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  !(value instanceof Date) &&
  !ArrayBuffer.isView(value) &&
  !(value instanceof ArrayBuffer)

// Lit `field` au premier niveau du where ou dans une clé composite (`id_serviceId`). Exiger le `_`
// écarte OR/AND/NOT et les filtres de relation, qui doivent rester refusés.
const whereValue = (where: unknown, field: string): unknown => {
  if (!isDict(where)) {
    return undefined
  }
  if (field in where) {
    return where[field]
  }
  for (const [key, value] of Object.entries(where)) {
    if (key.includes('_') && isDict(value) && field in value) {
      return value[field]
    }
  }
  return undefined
}

const expectedValue = (
  store: TenantStore,
  field: string,
  model: string,
  operation: string,
): string => {
  if (store.kind !== 'tenant') {
    throw new TenantScopeMissingError(model, operation, field)
  }
  const value =
    field === 'serviceId'
      ? store.tenant.serviceId
      : store.tenant.establishmentId
  // Refuse toute valeur qui n'est pas une chaîne non vide : un champ absent plutôt qu'à `null`
  // ne doit jamais se comparer par accident à un `where` sans filtre (les deux valant
  // `undefined`).
  if (typeof value !== 'string' || value.length === 0) {
    throw new TenantScopeMissingError(model, operation, field)
  }
  return value
}

const assertWhereLike = (
  model: string,
  operation: string,
  where: unknown,
  field: string,
  store: TenantStore,
): void => {
  const expected = expectedValue(store, field, model, operation)
  if (whereValue(where, field) !== expected) {
    throw new TenantScopeMissingError(model, operation, field)
  }
}

const assertWhere = (
  model: string,
  operation: string,
  args: Dict,
  field: string,
  store: TenantStore,
): void => assertWhereLike(model, operation, args.where, field, store)

// Une chaîne non vide seulement : `undefined` ne doit jamais égaler un where sans filtre.
const assertNoTenantMove = (
  model: string,
  operation: string,
  data: unknown,
  store: TenantStore,
): void => {
  if (!isDict(data)) {
    return
  }
  const family = familyOf(model)
  if (
    family === 'service' &&
    'serviceId' in data &&
    data.serviceId !== expectedValue(store, 'serviceId', model, operation)
  ) {
    throw new TenantScopeMissingError(model, operation, 'serviceId')
  }
  if (
    family !== 'global' &&
    'establishmentId' in data &&
    data.establishmentId !==
      expectedValue(store, 'establishmentId', model, operation)
  ) {
    throw new TenantScopeMissingError(model, operation, 'establishmentId')
  }
}

// Vérifie que `row` porte les colonnes de tenant attendues pour son modèle. Une ligne imbriquée
// peut omettre serviceId : Prisma l'hérite du parent déjà vérifié par la clé composite, ou refuse.
const assertRowScope = (
  model: string,
  operation: string,
  row: Dict,
  store: TenantStore,
  nested: boolean,
): void => {
  const family = familyOf(model)
  if (
    family === 'service' &&
    !(nested && row.serviceId === undefined) &&
    row.serviceId !== expectedValue(store, 'serviceId', model, operation)
  ) {
    throw new TenantScopeMissingError(model, operation, 'serviceId')
  }
  if (
    family !== 'global' &&
    row.establishmentId !==
      expectedValue(store, 'establishmentId', model, operation)
  ) {
    throw new TenantScopeMissingError(model, operation, 'establishmentId')
  }
}

const isNestedWrite = (value: unknown): value is Dict =>
  isDict(value) && WRITE_VERBS.some((verb) => verb in value)

// Prisma accepte partout la valeur seule ou un tableau de valeurs.
const asEntries = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [value]

// `connect` / `set` : chaque entrée doit porter, directement ou via une clé composite, la
// colonne de tenant de la famille de l'enfant — sinon on pourrait rattacher à la ligne courante
// un enregistrement d'un autre tenant qui existe déjà.
const assertConnectEntries = (
  model: string,
  operation: string,
  value: unknown,
  field: string,
  store: TenantStore,
): void => {
  for (const entry of asEntries(value)) {
    assertWhereLike(model, operation, entry, field, store)
  }
}

// `connectOrCreate` : la branche `create` est vérifiée comme un create (récursif, colonnes
// exigées), la branche `where` comme un connect (colonne de tenant exigée).
const assertConnectOrCreate = (
  model: string,
  operation: string,
  value: unknown,
  field: string,
  store: TenantStore,
): void => {
  for (const entry of asEntries(value)) {
    if (!isDict(entry)) {
      continue
    }
    if ('create' in entry) {
      assertData(model, `${operation}.create`, entry.create, store, true)
    }
    assertWhereLike(model, `${operation}.where`, entry.where, field, store)
  }
}

// Un `upsert` imbriqué crée ou met à jour un enfant : sa branche `create` est vérifiée comme
// un create (colonnes de tenant exigées, récursif), sa branche `update` comme une charge de
// mise à jour. La valeur peut être un objet ou un tableau.
const assertNestedUpsert = (
  childModel: string,
  operation: string,
  value: unknown,
  store: TenantStore,
): void => {
  for (const entry of asEntries(value)) {
    if (!isDict(entry)) {
      continue
    }
    if ('create' in entry) {
      assertData(childModel, `${operation}.create`, entry.create, store, true)
    }
    assertUpdatePayload(childModel, `${operation}.update`, entry.update, store)
  }
}

// Un `update` / `updateMany` imbriqué ne choisit pas librement sa ligne (la relation s'en
// charge), mais rien n'empêcherait son `data` de déplacer l'enfant vers un autre tenant, ni d'y
// imbriquer une écriture non vérifiée. Prisma accepte la forme `{ where, data }` comme la forme
// courte où l'entrée EST le `data`.
const assertNestedUpdate = (
  childModel: string,
  operation: string,
  value: unknown,
  store: TenantStore,
): void => {
  for (const entry of asEntries(value)) {
    const data = isDict(entry) && 'data' in entry ? entry.data : entry
    assertUpdatePayload(childModel, operation, data, store)
  }
}

// Vérifie une écriture imbriquée déclarée, verbe par verbe.
const assertNestedWrite = (
  childModel: string,
  operation: string,
  value: Dict,
  store: TenantStore,
): void => {
  const field =
    familyOf(childModel) === 'service' ? 'serviceId' : 'establishmentId'
  if ('create' in value) {
    assertData(childModel, `${operation}.create`, value.create, store, true)
  }
  if (isDict(value.createMany) && 'data' in value.createMany) {
    assertData(
      childModel,
      `${operation}.createMany`,
      value.createMany.data,
      store,
      true,
    )
  }
  if ('connectOrCreate' in value) {
    assertConnectOrCreate(
      childModel,
      `${operation}.connectOrCreate`,
      value.connectOrCreate,
      field,
      store,
    )
  }
  if ('connect' in value) {
    assertConnectEntries(
      childModel,
      `${operation}.connect`,
      value.connect,
      field,
      store,
    )
  }
  if ('set' in value) {
    assertConnectEntries(
      childModel,
      `${operation}.set`,
      value.set,
      field,
      store,
    )
  }
  // `upsert` imbriqué : `'create' in value` ci-dessus capte le verbe `create`, pas
  // `upsert.create` — sa branche de création doit donc être vérifiée à part.
  if ('upsert' in value) {
    assertNestedUpsert(childModel, `${operation}.upsert`, value.upsert, store)
  }
  // `update` / `updateMany` imbriqués : la relation garantit QUELLE ligne est touchée, pas ce
  // qu'on y écrit.
  if ('update' in value) {
    assertNestedUpdate(childModel, `${operation}.update`, value.update, store)
  }
  if ('updateMany' in value) {
    assertNestedUpdate(
      childModel,
      `${operation}.updateMany`,
      value.updateMany,
      store,
    )
  }
  // delete/deleteMany/disconnect imbriqués n'écrivent rien et ne visent que des enfants déjà rattachés
  // au parent vérifié.
}

// Toute écriture imbriquée doit porter sur une relation déclarée dans NESTED_RELATIONS : une
// relation absente de la liste est refusée plutôt que laissée sans contrôle.
const assertNestedRelations = (
  model: string,
  operation: string,
  row: Dict,
  store: TenantStore,
): void => {
  const relations = NESTED_RELATIONS[model] ?? {}
  for (const [relationField, value] of Object.entries(row)) {
    if (!isNestedWrite(value)) {
      continue
    }
    const childModel = relations[relationField]
    if (!childModel) {
      throw new TenantScopeMissingError(
        model,
        operation,
        `relation '${relationField}' non déclarée — l'ajouter à NESTED_RELATIONS['${model}']`,
      )
    }
    assertNestedWrite(childModel, `${operation}>${relationField}`, value, store)
  }
}

const assertData = (
  model: string,
  operation: string,
  data: unknown,
  store: TenantStore,
  nested = false,
): void => {
  const rows = Array.isArray(data) ? data : [data]
  for (const row of rows) {
    if (!isDict(row)) {
      throw new TenantScopeMissingError(model, operation, 'data')
    }
    assertRowScope(model, operation, row, store, nested)
    assertNestedRelations(model, operation, row, store)
  }
}

// Écriture de tête sous superadmin : sans tenant ambiant, pas d'assertRowScope, mais la même
// récursion. Les écritures imbriquées repassent par assertData et sont donc refusées vers du tenant.
const assertSuperAdminWriteRow = (
  model: string,
  operation: string,
  data: unknown,
  store: TenantStore,
): void => {
  const rows = Array.isArray(data) ? data : [data]
  for (const row of rows) {
    if (!isDict(row)) {
      throw new TenantScopeMissingError(model, operation, 'data')
    }
    assertNestedRelations(model, operation, row, store)
  }
}

// Choisit, pour l'appel de tête (pas les imbriqués, qui repassent toujours par assertData plus
// haut), le contrôle complet (tenant) ou la variante sans assertRowScope (superadmin).
const assertWriteData = (
  model: string,
  operation: string,
  data: unknown,
  store: TenantStore,
): void => {
  if (store.kind === 'tenant') {
    assertData(model, operation, data, store)
    return
  }
  assertSuperAdminWriteRow(model, operation, data, store)
}

// `false` et `undefined` (inclusion conditionnelle) ne ramènent aucune ligne.
const includedRelationEntries = (value: unknown): [string, unknown][] =>
  isDict(value)
    ? Object.entries(value).filter(
        ([, included]) => included !== false && included !== undefined,
      )
    : []

const includedRelationKeys = (value: unknown): string[] =>
  includedRelationEntries(value).map(([key]) => key)

// Sans contexte, include d'une relation de tenant depuis un modèle global : findUnique seulement.
const assertGlobalInclude = (
  model: string,
  operation: string,
  args: Dict,
): void => {
  const tenantRelations = GLOBAL_TENANT_RELATIONS[model]
  if (!tenantRelations) {
    return
  }
  const requested = [
    ...includedRelationKeys(args.include),
    ...includedRelationKeys(args.select),
  ]
  const touchesTenantData = requested.some((key) =>
    tenantRelations.includes(key),
  )
  if (touchesTenantData && !UNIQUE_READ_OPERATIONS.has(operation)) {
    throw new TenantScopeMissingError(
      model,
      operation,
      'include/select sur une relation de tenant hors findUnique(OrThrow)',
    )
  }
}

// Une relation établissement → service doit filtrer sur le service courant, à toute profondeur :
// la ligne parente n'est bornée que par établissement.
const assertServiceRelationFilter = (
  model: string,
  operation: string,
  relationField: string,
  value: unknown,
  store: TenantStore | undefined,
): void => {
  const detail =
    `include/select '${relationField}' vers un modèle de service sans filtre` +
    ` — ajouter { where: { serviceId } } sur '${relationField}'`
  // Pas de service courant (administration d'établissement ou aucun contexte) : refusé.
  const expected = store?.kind === 'tenant' ? store.tenant.serviceId : null
  if (typeof expected !== 'string' || expected.length === 0) {
    throw new TenantScopeMissingError(model, operation, detail)
  }
  if (!isDict(value) || whereValue(value.where, 'serviceId') !== expected) {
    throw new TenantScopeMissingError(model, operation, detail)
  }
}

// Sous superadmin, aucun where de racine ne borne la lecture : franchir un modèle global, dans un sens
// ou dans l'autre, ouvrirait les données de tous les établissements. Refusé à toute profondeur.
const assertNoGlobalBridgeUnderSuperAdmin = (
  model: string,
  childModel: string,
  operation: string,
  relationField: string,
  store: TenantStore | undefined,
): void => {
  if (store?.kind !== 'superadmin') {
    return
  }
  if (familyOf(model) !== 'global' && familyOf(childModel) !== 'global') {
    return
  }
  throw new TenantScopeMissingError(
    model,
    operation,
    `relation '${relationField}' franchit un modèle global (${model} <-> ${childModel}) — refusée sous superadmin, qui n'a pas de tenant ambiant pour borner ce que ce pont exposerait`,
  )
}

// Sous tenant comme superadmin, repartir d'un modèle global par une relation à-plusieurs
// (`User.establishmentMemberships`) sort de l'établissement du contexte, en lecture comme en
// écriture (tenant-guard-pont-global.test.ts). La relation à-un vers un global reste permise.
// Ne s'applique pas sans contexte : `UserRepository.findByID` lit ainsi les appartenances du compte
// à chaque requête authentifiée.
const assertNoGlobalToManyBridge = (
  model: string,
  relation: ModelRelation,
  operation: string,
  relationField: string,
  store: TenantStore | undefined,
): void => {
  if (store?.kind !== 'tenant' && store?.kind !== 'superadmin') {
    return
  }
  if (familyOf(model) !== 'global' || !relation.list) {
    return
  }
  throw new TenantScopeMissingError(
    model,
    operation,
    `relation '${relationField}' repart du modèle global ${model} vers PLUSIEURS ${relation.model} — rien ne borne ces lignes à l'établissement du contexte ; lire ${relation.model} par sa propre racine, filtrée`,
  )
}

// Partagé par include et select : filtre établissement → service, refus des ponts globaux, puis
// récursion. Le refus superadmin passe d'abord pour garder ses messages.
const assertNestedIncludeEntry = (
  model: string,
  relation: ModelRelation,
  operation: string,
  relationField: string,
  value: unknown,
  store: TenantStore | undefined,
): void => {
  const childModel = relation.model
  if (
    familyOf(model) === 'establishment' &&
    familyOf(childModel) === 'service'
  ) {
    assertServiceRelationFilter(model, operation, relationField, value, store)
  }
  assertNoGlobalBridgeUnderSuperAdmin(
    model,
    childModel,
    operation,
    relationField,
    store,
  )
  assertNoGlobalToManyBridge(model, relation, operation, relationField, store)
  if (isDict(value)) {
    assertNestedInclude(
      childModel,
      `${operation}>${relationField}`,
      value,
      store,
    )
  }
}

const assertNestedInclude = (
  model: string,
  operation: string,
  args: Dict,
  store: TenantStore | undefined,
): void => {
  const relations = MODEL_RELATIONS[model] ?? {}
  // `_count` compris : il compte des enfants sans les filtrer.
  for (const [relationField, value] of includedRelationEntries(args.include)) {
    const relation = relations[relationField]
    if (!relation) {
      throw new TenantScopeMissingError(
        model,
        operation,
        `relation '${relationField}' non déclarée — l'ajouter à MODEL_RELATIONS['${model}']`,
      )
    }
    assertNestedIncludeEntry(
      model,
      relation,
      operation,
      relationField,
      value,
      store,
    )
  }
  // `select` mêle colonnes et relations : seules les relations connues sont vérifiées, mais `_count`
  // est refusé explicitement.
  for (const [relationField, value] of includedRelationEntries(args.select)) {
    if (relationField === '_count') {
      throw new TenantScopeMissingError(
        model,
        operation,
        "'_count' compte des enfants sans les filtrer, refusé sous select comme sous include",
      )
    }
    const relation = relations[relationField]
    if (!relation) {
      continue
    }
    assertNestedIncludeEntry(
      model,
      relation,
      operation,
      relationField,
      value,
      store,
    )
  }
}

// Pas de contrôle des colonnes de tenant ici : assertNoTenantMove s'en charge.
const assertNestedRelationsInUpdate = (
  model: string,
  operation: string,
  data: unknown,
  store: TenantStore,
): void => {
  if (isDict(data)) {
    assertNestedRelations(model, operation, data, store)
  }
}

// Mutuellement récursive avec assertNestedWrite, d'où la déclaration `function`.
function assertUpdatePayload(
  model: string,
  operation: string,
  data: unknown,
  store: TenantStore,
): void {
  assertNoTenantMove(model, operation, data, store)
  assertNestedRelationsInUpdate(model, operation, data, store)
}

// Sous superadmin, toute opération globale doit être déclarée (SUPERADMIN_GLOBAL_OPERATIONS).
const assertSuperAdminGlobalOperationDeclared = (
  model: string,
  operation: string,
): void => {
  const permises = SUPERADMIN_GLOBAL_OPERATIONS[model]
  if (!permises?.includes(operation)) {
    throw new TenantScopeMissingError(model, operation, 'superadmin')
  }
}

// Une écriture globale n'ouvre que sa propre ligne : tout `data` imbriqué est refusé, sous tenant
// comme sous superadmin. L'écriture plate sur la ligne globale reste ouverte sous tenant
// (`Establishment.deleteMany({})`), faute de colonne à comparer.
const assertGlobalNestedWrite = (
  model: string,
  operation: string,
  args: Dict,
  store: TenantStore,
): void => {
  if (WRITE_OPERATIONS.has(operation)) {
    assertSuperAdminWriteRow(
      model,
      operation,
      operation === 'upsert' ? args.create : args.data,
      store,
    )
  }
  if (UPDATE_OPERATIONS.has(operation)) {
    assertSuperAdminWriteRow(model, operation, args.data, store)
  }
  if (operation === 'upsert') {
    assertSuperAdminWriteRow(model, `${operation}.update`, args.update, store)
  }
}

// Porte du contexte « aucun contexte », jumelle de la porte superadmin.
const assertNoContextGlobalOperationDeclared = (
  model: string,
  operation: string,
): void => {
  const permises = NO_CONTEXT_GLOBAL_OPERATIONS[model]
  if (!permises?.includes(operation)) {
    throw new TenantScopeMissingError(model, operation, 'sans-contexte')
  }
}

const assertGlobalScope = (
  model: string,
  operation: string,
  args: Dict,
  store: TenantStore | undefined,
): void => {
  // En premier : sans store, un modèle global ne rencontrait aucune porte.
  if (!store) {
    assertNoContextGlobalOperationDeclared(model, operation)
  }
  if (store?.kind === 'superadmin') {
    assertSuperAdminGlobalOperationDeclared(model, operation)
  }
  // Sans contexte, l'écriture imbriquée reste non vérifiée (voir NO_CONTEXT_GLOBAL_OPERATIONS).
  if (store?.kind === 'superadmin' || store?.kind === 'tenant') {
    assertGlobalNestedWrite(model, operation, args, store)
  }
  assertGlobalInclude(model, operation, args)
  if (store?.kind !== 'system') {
    assertNestedInclude(model, operation, args, store)
  }
}

// Porte superadmin : vérifie la permission puis laisse la descente structurelle s'appliquer comme
// sous tenant ; un `return` ici laissait un include imbriqué atteindre `Patient`.
const assertSuperAdminOperationDeclared = (
  model: string,
  operation: string,
): void => {
  const permises = SUPERADMIN_OPERATIONS[model]
  if (!permises?.includes(operation)) {
    throw new TenantScopeMissingError(model, operation, 'superadmin')
  }
}

// Le where n'est comparé qu'à un tenant ambiant, que le superadmin n'a pas.
const assertTenantReadScope = (
  model: string,
  operation: string,
  args: Dict,
  field: string,
  store: TenantStore,
): void => {
  if (store.kind !== 'tenant') {
    return
  }
  assertWhere(model, operation, args, field, store)
  if (UPDATE_OPERATIONS.has(operation)) {
    assertUpdatePayload(model, operation, args.data, store)
  }
}

// Même garde que ci-dessus, pour la branche `update` d'un upsert.
const assertTenantUpsertPayload = (
  model: string,
  operation: string,
  args: Dict,
  store: TenantStore,
): void => {
  if (store.kind === 'tenant') {
    assertUpdatePayload(model, `${operation}.update`, args.update, store)
  }
}

// Vérifie qu'une opération Prisma porte le filtre de tenant attendu.
// Pure : testable sans client Prisma.
export const assertTenantScope = (
  input: { model: string; operation: string; args: Dict },
  store: TenantStore | undefined,
): void => {
  const { model, operation, args } = input
  const family = familyOf(model)
  if (family === 'global') {
    assertGlobalScope(model, operation, args, store)
    return
  }
  if (!store) {
    throw new TenantScopeMissingError(model, operation, 'context')
  }
  if (store.kind === 'system') {
    return
  }
  if (store.kind === 'superadmin') {
    assertSuperAdminOperationDeclared(model, operation)
  }
  const isRead = READ_OPERATIONS.has(operation)
  const isWrite = WRITE_OPERATIONS.has(operation)
  // Une opération qui n'appartient à aucun des deux ensembles connus est refusée : mieux vaut
  // bloquer une opération légitime que laisser filer une opération future non vérifiée.
  if (!isRead && !isWrite) {
    throw new TenantScopeMissingError(model, operation, 'operation')
  }
  // Lectures comme écritures, tenant comme superadmin : un `create ... include` expose autant qu'un
  // `findMany ... include`. Sous superadmin la transition établissement → service est toujours refusée.
  if (family === 'establishment' || family === 'service') {
    assertNestedInclude(model, operation, args, store)
  }
  const field = family === 'service' ? 'serviceId' : 'establishmentId'
  if (isRead) {
    assertTenantReadScope(model, operation, args, field, store)
  }
  if (isWrite) {
    const data = operation === 'upsert' ? args.create : args.data
    assertWriteData(model, operation, data, store)
  }
  if (operation === 'upsert') {
    assertTenantUpsertPayload(model, operation, args, store)
  }
}

export const buildTenantGuardExtension = (
  tenantContext: TenantContextInterface,
) =>
  Prisma.defineExtension({
    name: 'tenantGuard',
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          assertTenantScope(
            { model, operation, args: args as Dict },
            tenantContext.peek(),
          )
          return query(args)
        },
      },
    },
  })
