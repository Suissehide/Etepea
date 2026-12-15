// Matrice des habilitations. Référence : docs/multi-tenant/habilitations.md.
// Ce fichier est dupliqué à l'identique dans soignant/src/utils/permissions.ts ;
// un test unitaire back vérifie l'égalité des deux copies.

export type RolePreset =
  | 'COORDINATEUR'
  | 'INTERVENANT'
  | 'SECRETARIAT'
  | 'LECTURE'
export type EstablishmentRole = 'ADMIN' | 'MEMBER'

// Catalogue exhaustif des clés de service : le type `ServicePermission` en dérive.
export const SERVICE_PERMISSION_KEYS = [
  'planning:read',
  // Le planning en détail (2026-12-08) : ces six clés remplacent l'ancienne `planning:write`.
  // Créneaux du planning, un droit par geste (dupliquer = créer, déplacer = modifier).
  'planning-slots:create',
  'planning-slots:update',
  'planning-slots:delete',
  // Poser un parcours sur le planning, le modifier, le retirer.
  'planning-pathways:write',
  // Bloquer et débloquer des semaines (semaines interdites).
  'forbidden-weeks:write',
  // Annuler une suppression du planning depuis le journal ou la notification.
  'planning:restore',
  'referentials:read',
  'patient:read',
  'patient:write',
  'patient:delete',
  'clinical:read',
  'clinical:write',
  'appointment:write',
  'pdf:export',
  'tasks:read',
  'tasks:write',
  'notifications:own',
  'members:read',
  // Gerer l'equipe du SEUL service courant : inviter, changer le role de service, retirer.
  // Distincte de `members:manage` (etablissement), qui porte les comptes et les
  // rattachements : un coordinateur n'en a aucun.
  'service-members:manage',
  // Journal des consultations du service courant. Distincte de `access-log:read` (établissement) :
  // `hasPermission` choisit sa branche selon l'ensemble qui contient la chaîne, une permission présente
  // dans les deux ferait toujours échouer la route d'administration.
  'consultations:read',
  // Journal d'activite du SEUL service courant (chef de service). Nom distinct d'`activity-log:read`
  // pour la meme raison que `consultations:read`.
  'service-journal:read',
  // Indicateurs ARS agrégés, sans donnée nominative. Non accordée à LECTURE.
  'stats:read',
  // Saisir les indicateurs ARS a renseigner a la main (2.5, 4.2) du service courant.
  'stats:write',
  // Tableau de bord agrégé ; accordée à LECTURE, c'est l'écran de la direction.
  'activity:read',
  // Ajouter (RDV, collectif) depuis le Dashboard, qui reste en consultation pour les autres rôles.
  'dashboard:write',
  'pathway-templates:write',
  'thematics:write',
  'soignants:write',
  'locations:write',
  'diagnostic-templates:write',
  'pdf-design:write',
  'patient-form:write',
  'patient:create',
  'appointment:create',
  'dashboard:read',
  'agenda:read',
  'patients:read',
  'suivi:read',
  // Bouton « Nouveau rendez-vous » du panneau ; créer ailleurs reste `appointment:create`.
  'appointment:shortcut',
  // Chercher « Un ou plusieurs parcours » dans « Nouveau rendez-vous » ; sans elle, par thématique seulement.
  'appointment:search-pathways',
  // Cycle de semaines du Planning (S1, S2…), distinct des modèles de parcours.
  'planning-cycle:write',
  // Espace patient : inviter, révoquer, remettre des documents, régler l'espace.
  'patient-portal:manage',
] as const
export type ServicePermission = (typeof SERVICE_PERMISSION_KEYS)[number]

// Lire créneaux, modèles, cycle et semaines bloquées : l'Agenda et le Tableau de bord les affichent aussi.
export const PLANNING_VIEW = [
  'planning:read',
  'agenda:read',
  'dashboard:read',
] as const satisfies readonly ServicePermission[]

// Toute clé qui change quelque chose sur l'écran Planning : l'une d'elles suffit pour l'ouvrir.
export const PLANNING_EDIT_KEYS = [
  'planning-slots:create',
  'planning-slots:update',
  'planning-slots:delete',
  'planning-pathways:write',
  'forbidden-weeks:write',
  'planning:restore',
  'planning-cycle:write',
  'pathway-templates:write',
] as const satisfies readonly ServicePermission[]

export type EstablishmentPermission =
  | 'services:manage'
  | 'members:manage'
  | 'activity-log:read'
  | 'activity-log:write'
  | 'access-log:read'
  | 'establishment:rename'
  | 'roles:manage'

// Portée par `User.isSuperAdmin` : `requireSuperAdmin` tranche seul.
export type SuperAdminPermission = 'establishments:manage'

export type Permission =
  | ServicePermission
  | EstablishmentPermission
  | SuperAdminPermission

const DAILY_TABS: readonly ServicePermission[] = [
  'dashboard:read',
  'agenda:read',
  'patients:read',
  'suivi:read',
]

const READ_ALL: readonly ServicePermission[] = [
  ...DAILY_TABS,
  'planning:read',
  'referentials:read',
  'patient:read',
  'notifications:own',
  'members:read',
]

export const DEFAULT_ROLE_NAMES: Record<RolePreset, string> = {
  COORDINATEUR: 'Coordinateur',
  INTERVENANT: 'Intervenant',
  SECRETARIAT: 'Secrétariat',
  LECTURE: 'Lecture seule',
}

export const DEFAULT_ROLE_PERMISSIONS: Record<
  RolePreset,
  readonly ServicePermission[]
> = {
  COORDINATEUR: [
    ...READ_ALL,
    'planning-slots:create',
    'planning-slots:update',
    'planning-slots:delete',
    'planning-pathways:write',
    'forbidden-weeks:write',
    'planning:restore',
    'pathway-templates:write',
    'planning-cycle:write',
    'thematics:write',
    'soignants:write',
    'locations:write',
    'diagnostic-templates:write',
    'pdf-design:write',
    'patient-form:write',
    'patient:create',
    'appointment:create',
    'appointment:shortcut',
    'appointment:search-pathways',
    'patient:write',
    'patient:delete',
    'clinical:read',
    'clinical:write',
    'appointment:write',
    'pdf:export',
    'tasks:read',
    'tasks:write',
    'consultations:read',
    'service-members:manage',
    'service-journal:read',
    'stats:read',
    'stats:write',
    'activity:read',
    'dashboard:write',
    'patient-portal:manage',
  ],
  INTERVENANT: [
    ...READ_ALL,
    'patient:create',
    'appointment:create',
    'appointment:shortcut',
    'appointment:search-pathways',
    'patient:write',
    'clinical:read',
    'clinical:write',
    'appointment:write',
    'pdf:export',
    'tasks:read',
    'tasks:write',
  ],
  SECRETARIAT: [
    ...READ_ALL,
    'patient:create',
    'appointment:create',
    'appointment:shortcut',
    'appointment:search-pathways',
    'patient:write',
    'appointment:write',
    'pdf:export',
    'tasks:read',
    'tasks:write',
  ],
  LECTURE: [...READ_ALL, 'activity:read'],
}

export const ESTABLISHMENT_PERMISSIONS: Record<
  EstablishmentRole,
  readonly EstablishmentPermission[]
> = {
  ADMIN: [
    'services:manage',
    'members:manage',
    'activity-log:read',
    'activity-log:write',
    'access-log:read',
    'establishment:rename',
    'roles:manage',
  ],
  MEMBER: [],
}

export const ALL_SERVICE_PERMISSIONS: readonly ServicePermission[] =
  SERVICE_PERMISSION_KEYS

const SERVICE_PERMISSION_SET: ReadonlySet<string> = new Set(
  SERVICE_PERMISSION_KEYS,
)

export const isServicePermission = (
  permission: Permission,
): permission is ServicePermission => SERVICE_PERMISSION_SET.has(permission)

export const parsePermissions = (raw: readonly string[]): ServicePermission[] =>
  SERVICE_PERMISSION_KEYS.filter((key) => raw.includes(key))

const ESTABLISHMENT_PERMISSION_SET: ReadonlySet<string> = new Set(
  Object.values(ESTABLISHMENT_PERMISSIONS).flat(),
)

export const isEstablishmentPermission = (
  permission: Permission,
): permission is EstablishmentPermission =>
  ESTABLISHMENT_PERMISSION_SET.has(permission)

export type RoleSet = {
  servicePermissions: readonly ServicePermission[] | null
  establishmentRole: EstablishmentRole | null
}

export const hasPermission = (
  roles: RoleSet,
  permission: Permission,
): boolean => {
  if (isServicePermission(permission)) {
    // Les listes de choix servent à tous les écrans : tout membre du service les lit, quel que soit son rôle.
    if (permission === 'referentials:read') {
      return roles.servicePermissions !== null
    }
    return roles.servicePermissions?.includes(permission) ?? false
  }
  if (isEstablishmentPermission(permission)) {
    return (
      roles.establishmentRole !== null &&
      ESTABLISHMENT_PERMISSIONS[roles.establishmentRole].includes(permission)
    )
  }
  // Une SuperAdminPermission (`establishments:manage`) : aucun rôle d'établissement ou de
  // service ne l'accorde jamais — voir le commentaire au-dessus de son type.
  return false
}
