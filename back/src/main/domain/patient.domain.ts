import Boom from '@hapi/boom'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import * as XLSX from 'xlsx'

import type { AppointmentType } from '../../generated/enums'
import {
  type TimeOfDay,
  timeOfDaySchema,
} from '../interfaces/http/fastify/schemas/patient.schema'
import type { IocContainer } from '../types/application/ioc'
import type { NotificationDispatcherInterface } from '../types/domain/notificationDispatcher.interface'
import type {
  EnrollExistingPatientInPathwaysInput,
  EnrollmentAppointment,
  EnrollmentPreview,
  EnrollmentResult,
  EnrollPatientInPathwaysInput,
  PathwayEnrollmentInput,
  PatientCreateEntityDomain,
  PatientDetailDomain,
  PatientDomainInterface,
  PatientEntityDomain,
  PatientExportFilters,
  PatientExportOptions,
  PatientExportResult,
  PatientIdentitySearchResultDomain,
  PatientPathwayDomain,
  PatientUpdateEntityDomain,
  PatientWithAppointmentsDomain,
  PatientWithTagsDomain,
  RemoveFromPathwayResult,
} from '../types/domain/patient.domain.interface'
import type { PatientServiceFileDomainInterface } from '../types/domain/patientServiceFile.domain.interface'
import type { AppointmentRepositoryInterface } from '../types/infra/orm/repositories/appointment.repository.interface'
import type { EnrollmentIssueRepositoryInterface } from '../types/infra/orm/repositories/enrollmentIssue.repository.interface'
import type {
  PathwayRepositoryInterface,
  PathwayWithSlotsRepo,
} from '../types/infra/orm/repositories/pathway.repository.interface'
import type { PathwayTemplateRepositoryInterface } from '../types/infra/orm/repositories/pathwayTemplate.repository.interface'
import type {
  PatientForExportEntityRepo,
  PatientIdentitySearchFilters,
  PatientRepositoryInterface,
} from '../types/infra/orm/repositories/patient.repository.interface'
import type {
  ServiceFieldEntityRepo,
  ServiceFieldRepositoryInterface,
} from '../types/infra/orm/repositories/serviceField.repository.interface'
import type { SlotWithSettingsAndAppointmentsRepo } from '../types/infra/orm/repositories/slot.repository.interface'
import type {
  SubThematicEntityRepo,
  SubThematicRepositoryInterface,
} from '../types/infra/orm/repositories/subThematic.repository.interface'
import type { ThematicRepositoryInterface } from '../types/infra/orm/repositories/thematic.repository.interface'
import type { Logger } from '../types/utils/logger'
import type { TenantContextInterface } from '../types/utils/tenant-context'
import type { AppEventBus } from '../utils/app-event-bus'
import { hasPermission } from '../utils/permissions'
import { asValues } from '../utils/service-field-types'
import { byGapThenDate, gapRank, type Interval } from '../utils/slot-gap'

dayjs.extend(utc)

const orEmpty = (value: string | null | undefined): string => value ?? ''
const formatDate = (value: Date | string | null | undefined): string =>
  value ? dayjs(value).format('DD/MM/YYYY') : ''

type TemplateFlags = { id: string; mainTag: string; optional: boolean }
type PrincipalSpan = { start?: Date; end?: Date }
type SlotDuration = (slot: SlotWithSettingsAndAppointmentsRepo) => number
type PatientAppointments = { appointment: Interval }[]
const GAP_SEARCH_DAYS = 14

// Date choisie : son heure compte. Date calculée : toute la journée.
const earliestSlotStart = (startDate: Date, chosen?: Date): Date => {
  if (chosen) {
    return startDate
  }
  const day = new Date(startDate)
  day.setHours(0, 0, 0, 0)
  return day
}
// Un échec d'inscription devient un échec partiel affiché à l'écran. Seul un Boom porte un message
// écrit par notre code ; pour toute autre erreur, seule sa classe va au journal et la réponse reçoit
// un texte générique (un message Prisma recopie les arguments).
const describeEnrollmentFailure = (
  context: string,
  error: unknown,
): { reason: string; logLine: string } => {
  if (Boom.isBoom(error)) {
    return {
      reason: error.message,
      logLine: `Erreur lors de l'inscription ${context}: ${error.message}`,
    }
  }
  const errorClass =
    error instanceof Error ? error.constructor.name : typeof error
  return {
    reason: `Erreur inattendue lors de l'inscription ${context}`,
    logLine: `Erreur inattendue lors de l'inscription ${context} [${errorClass}]`,
  }
}

// En-tête, largeur et valeur de chaque colonne de l'export, ensemble. Dates d'entrée et de sortie :
// sur le sous-dossier du service, `null` sans sous-dossier.
type ExportColumn = {
  header: string
  width: number
  value: (p: PatientForExportEntityRepo) => string
  // Colonnes cliniques : presentes seulement pour qui a `clinical:read`.
  clinical?: boolean
}

const EXPORT_COLUMNS: ExportColumn[] = [
  { header: 'Nom', width: 16, value: (p) => orEmpty(p.lastName) },
  { header: 'Prénom', width: 16, value: (p) => orEmpty(p.firstName) },
  { header: 'Genre', width: 10, value: (p) => orEmpty(p.gender) },
  {
    header: 'Date de naissance',
    width: 18,
    value: (p) => formatDate(p.birthDate),
  },
  { header: 'Téléphone', width: 16, value: (p) => orEmpty(p.phone1) },
  { header: 'Téléphone 2', width: 16, value: (p) => orEmpty(p.phone2) },
  { header: 'Email', width: 28, value: (p) => orEmpty(p.email) },
  {
    header: "Date d'entrée",
    width: 14,
    value: (p) => formatDate(p.serviceFile?.entryDate),
  },
  {
    header: 'Date de sortie',
    width: 14,
    value: (p) => formatDate(p.serviceFile?.exitDate),
  },
  {
    header: 'Parcours',
    width: 30,
    value: (p) => p.pathwayTemplateTags.join(', '),
  },
  { header: 'Profession', width: 20, value: (p) => orEmpty(p.occupation) },
  {
    header: "Niveau d'étude",
    width: 18,
    value: (p) => orEmpty(p.educationLevel),
  },
  { header: 'Distance', width: 14, value: (p) => orEmpty(p.distance) },
  {
    header: 'Notes',
    width: 40,
    value: (p) => orEmpty(p.serviceFile?.notes),
    clinical: true,
  },
]

// En-tete = libelle du champ, cellule = libelle du choix (ou la valeur telle quelle pour text/number).
const formatFieldValue = (
  field: ServiceFieldEntityRepo,
  value: unknown,
): string => {
  const label = (key: unknown) =>
    field.choices.find((c) => c.key === key)?.label ?? String(key)
  if (value === undefined || value === null) {
    return ''
  }
  if (field.type === 'choice') {
    return label(value)
  }
  if (field.type === 'multichoice') {
    return Array.isArray(value) ? value.map(label).join(', ') : ''
  }
  if (field.type === 'boolean') {
    return value === true ? 'Oui' : 'Non'
  }
  if (field.type === 'date' && typeof value === 'string') {
    // `dayjs.utc`, pas `formatDate` : une date sans heure ne doit pas glisser d'un jour selon le fuseau du serveur.
    return dayjs.utc(value).format('DD/MM/YYYY')
  }
  return String(value)
}

class PatientDomain implements PatientDomainInterface {
  private readonly logger: Logger
  private readonly patientRepository: PatientRepositoryInterface
  private readonly pathwayRepository: PathwayRepositoryInterface
  private readonly pathwayTemplateRepository: PathwayTemplateRepositoryInterface
  private readonly appointmentRepository: AppointmentRepositoryInterface
  private readonly enrollmentIssueRepository: EnrollmentIssueRepositoryInterface
  private readonly thematicRepository: ThematicRepositoryInterface
  private readonly subThematicRepository: SubThematicRepositoryInterface
  private readonly patientServiceFileDomain: PatientServiceFileDomainInterface
  private readonly serviceFieldRepository: ServiceFieldRepositoryInterface
  private readonly tenantContext: TenantContextInterface
  private readonly appEventBus: AppEventBus
  private readonly notificationDispatcher: NotificationDispatcherInterface

  constructor({
    patientRepository,
    pathwayRepository,
    pathwayTemplateRepository,
    appointmentRepository,
    enrollmentIssueRepository,
    thematicRepository,
    subThematicRepository,
    patientServiceFileDomain,
    serviceFieldRepository,
    tenantContext,
    appEventBus,
    notificationDispatcher,
    logger,
  }: IocContainer) {
    this.patientRepository = patientRepository
    this.pathwayRepository = pathwayRepository
    this.pathwayTemplateRepository = pathwayTemplateRepository
    this.appointmentRepository = appointmentRepository
    this.enrollmentIssueRepository = enrollmentIssueRepository
    this.thematicRepository = thematicRepository
    this.subThematicRepository = subThematicRepository
    this.patientServiceFileDomain = patientServiceFileDomain
    this.serviceFieldRepository = serviceFieldRepository
    this.tenantContext = tenantContext
    this.appEventBus = appEventBus
    this.notificationDispatcher = notificationDispatcher
    this.logger = logger
  }

  findAll(): Promise<PatientEntityDomain[]> {
    return this.patientRepository.findAll()
  }

  // Les champs `longtext` n'ont pas leur place dans la liste : retires de `data`/`clinicalData` ici, pas au depot.
  async findAllWithTags(): Promise<PatientWithTagsDomain[]> {
    const [patients, fields] = await Promise.all([
      this.patientRepository.findAllWithTags(),
      this.serviceFieldRepository.findAll(),
    ])
    const longKeys = new Set(
      fields.filter((f) => f.type === 'longtext').map((f) => f.key),
    )
    const withoutLong = (values: unknown) =>
      Object.fromEntries(
        Object.entries(asValues(values)).filter(([k]) => !longKeys.has(k)),
      )
    return patients.map((p) => ({
      ...p,
      data: withoutLong(p.data),
      clinicalData: withoutLong(p.clinicalData),
    }))
  }

  // Sans `runAsSystem` : Patient est un modèle d'établissement, la lecture normale suffit.
  // `hasMore` vient du dépôt, qui possède la limite.
  searchByIdentity(
    filters: PatientIdentitySearchFilters,
  ): Promise<PatientIdentitySearchResultDomain> {
    return this.patientRepository.searchByIdentity(filters)
  }

  // `followedElsewhere` n'est calculé que si le service suit déjà ce patient : trouver quelqu'un ne
  // doit révéler que son identité, jamais son suivi (dossier-service.test.ts).
  async findByID(patientID: string): Promise<PatientDetailDomain> {
    const patient = await this.patientRepository.findByID(patientID)
    const hasFileHere =
      await this.patientServiceFileDomain.findByPatient(patientID)
    if (!hasFileHere) {
      return patient
    }
    const followedElsewhere =
      await this.patientServiceFileDomain.estSuiviAilleurs(patientID)
    return { ...patient, followedElsewhere }
  }

  async exportExcel(
    filters: PatientExportFilters,
    { includeClinicalFields }: PatientExportOptions,
  ): Promise<PatientExportResult> {
    const [patients, fields] = await Promise.all([
      this.patientRepository.findForExport(filters),
      this.serviceFieldRepository.findAll(),
    ])
    // Une colonne par champ actif, apres les colonnes fixes, triees par section puis ordre (deja rendu par `serviceFieldRepository.findAll()`), largeur fixe de 22.
    const fieldColumns: ExportColumn[] = fields
      .filter(
        (f) => f.archivedAt === null && (includeClinicalFields || !f.clinical),
      )
      .map((f) => ({
        header: f.label,
        width: 22,
        clinical: f.clinical,
        value: (p: PatientForExportEntityRepo) =>
          formatFieldValue(
            f,
            asValues(
              f.clinical ? p.serviceFile?.clinicalData : p.serviceFile?.data,
            )[f.key],
          ),
      }))
    const columns = [
      ...EXPORT_COLUMNS.filter((c) => includeClinicalFields || !c.clinical),
      ...fieldColumns,
    ]

    const rows = patients.map((p) =>
      Object.fromEntries(columns.map((c) => [c.header, c.value(p)])),
    )

    const ws = XLSX.utils.json_to_sheet(rows)
    ws['!cols'] = columns.map((c) => ({ wch: c.width }))

    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Patients')
    const buffer = XLSX.write(wb, {
      type: 'buffer',
      bookType: 'xlsx',
    }) as Buffer
    // Nombre de dossiers réellement rendus, pour le journal des consultations.
    return { buffer, count: patients.length }
  }

  async create(
    patientCreateParams: PatientCreateEntityDomain,
    userID: string,
  ): Promise<PatientEntityDomain> {
    const patientInputParams = {
      ...patientCreateParams,
      createDate: new Date().toISOString(),
    }
    const patient = await this.patientRepository.create(patientInputParams)
    // Créer un patient depuis un service, c'est le suivre dans ce service : sans sous-dossier, un patient
    // créé sans parcours disparaissait de toutes les listes. Un sous-dossier créé par erreur reste et
    // allume « suivi ailleurs », moindre mal qu'un dossier introuvable.
    await this.patientServiceFileDomain.ensureExists(patient.id)
    this.appEventBus.emit('patient.created', { userID, patientId: patient.id })
    return patient
  }

  async update(
    patientID: string,
    patientUpdateParams: PatientUpdateEntityDomain,
    userID: string,
  ): Promise<PatientEntityDomain> {
    const patient = await this.patientRepository.update(
      patientID,
      patientUpdateParams,
    )
    this.appEventBus.emit('patient.updated', { userID, patientId: patient.id })
    return patient
  }

  async delete(
    patientID: string,
    userID: string,
  ): Promise<PatientEntityDomain> {
    const patient = await this.patientRepository.findByID(patientID)
    const appointmentIDs = patient.appointmentPatients.map(
      (ap) => ap.appointment.id,
    )

    const deleted = await this.patientRepository.delete(patientID)

    if (appointmentIDs.length > 0) {
      await this.appointmentRepository.deleteOrphanedByIds(appointmentIDs)
    }

    // Le dossier n'existe plus quand le journal s'ecrit : son nom voyage avec l'evenement.
    this.appEventBus.emit('patient.deleted', {
      userID,
      patientId: deleted.id,
      detail: `${deleted.lastName} ${deleted.firstName}`,
    })
    return deleted
  }

  async countAppointmentsInPathway(
    patientID: string,
    pathwayID: string,
  ): Promise<{ count: number }> {
    const count = await this.patientRepository.countAppointmentsInPathway(
      patientID,
      pathwayID,
    )
    return { count }
  }

  async removeFromPathway(
    patientID: string,
    pathwayID: string,
    userID: string,
  ): Promise<RemoveFromPathwayResult> {
    // Lu avant le retrait : le parcours ne figure plus parmi ceux du patient ensuite.
    const parcours = (
      await this.patientRepository.getPathwaysForPatient(patientID)
    ).find((p) => p.pathwayID === pathwayID)
    const result = await this.patientRepository.removeFromPathway(
      patientID,
      pathwayID,
    )

    this.appEventBus.emit('patient.removedFromPathway', {
      userID,
      patientId: patientID,
      pathwayId: pathwayID,
      detail: parcours?.templateName
        ? `parcours ${parcours.templateName}`
        : undefined,
    })

    return result
  }

  getPathways(patientID: string): Promise<PatientPathwayDomain[]> {
    return this.patientRepository.getPathwaysForPatient(patientID)
  }

  async setPathwayPriorities(
    patientID: string,
    orderedPathwayIDs: string[],
  ): Promise<void> {
    await this.patientRepository.setPathwayPriorities(
      patientID,
      orderedPathwayIDs,
    )
  }

  async enrollPatientInPathways(
    enrollmentData: EnrollPatientInPathwaysInput,
    userID: string,
  ): Promise<EnrollmentResult> {
    const patient = await this.create(enrollmentData.patientData, userID)
    return this.processEnrollments(
      { ...patient, appointmentPatients: [], enrollmentIssues: [] },
      enrollmentData.pathways,
      enrollmentData.startDate,
      userID,
      enrollmentData.optionalsWithinPrincipal,
      enrollmentData.optionalsAllowGaps,
    )
  }

  async enrollExistingPatientInPathways(
    enrollmentData: EnrollExistingPatientInPathwaysInput,
    userID: string,
  ): Promise<EnrollmentResult> {
    const patient = await this.patientRepository.findByID(
      enrollmentData.patientID,
    )
    return this.processEnrollments(
      patient,
      enrollmentData.pathways,
      enrollmentData.startDate,
      userID,
      enrollmentData.optionalsWithinPrincipal,
      enrollmentData.optionalsAllowGaps,
    )
  }

  // Durée saisie, sinon celle de la sous-thématique, de la thématique choisie, puis de la thématique de chaque créneau.
  private async resolveDuration(
    enrollment: PathwayEnrollmentInput,
  ): Promise<SlotDuration> {
    if (enrollment.duration) {
      const { duration } = enrollment
      return () => duration
    }
    if (enrollment.subThematicID) {
      const { duration } = await this.subThematicRepository.findByID(
        enrollment.subThematicID,
      )
      return () => duration
    }
    if (enrollment.thematicID) {
      const thematic = await this.thematicRepository.findByID(
        enrollment.thematicID,
      )
      return () => thematic.duration ?? 30
    }
    const durations = new Map(
      (await this.allThematics()).map((t) => [t.id, t.duration]),
    )
    return (slot) => durations.get(slot.thematicId ?? '') ?? 30
  }

  // `thematicID` ne fixe plus que la durée : il doit tout de même appartenir au tenant, comme la sous-thématique.
  private async assertThematicBelongsToTenant(
    enrollment: PathwayEnrollmentInput,
  ): Promise<void> {
    if (enrollment.thematicID) {
      await this.thematicRepository.findByID(enrollment.thematicID)
    }
    if (enrollment.subThematicID) {
      await this.subThematicRepository.findByID(enrollment.subThematicID)
    }
  }

  private selectValidPathway(
    pathways: PathwayWithSlotsRepo[],
    enrollment: PathwayEnrollmentInput,
    patientAppointments: PatientAppointments,
    thematicDuration: SlotDuration,
    firstAppointmentOnly: boolean,
    startDate: Date,
  ): PathwayWithSlotsRepo | undefined {
    if (!firstAppointmentOnly) {
      return pathways.find((pathway) =>
        this.isPathwayAvailable(
          pathway.slots,
          enrollment.timeOfDay,
          patientAppointments,
          1,
          thematicDuration,
        ),
      )
    }
    const startOfDay = earliestSlotStart(startDate, enrollment.startDate)
    return pathways.find((pathway) =>
      pathway.slots
        .filter((slot) => new Date(slot.startDate) >= startOfDay)
        .sort(
          (a, b) =>
            new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
        )
        .some((slot) =>
          this.isSlotAvailable(
            slot,
            enrollment.timeOfDay,
            patientAppointments,
            1,
            thematicDuration,
          ),
        ),
    )
  }

  // Créneau ramené à la tranche qu'occupera le rendez-vous, avec son rang.
  private placed(
    slot: SlotWithSettingsAndAppointmentsRepo,
    patientAppointments: PatientAppointments,
    duration: SlotDuration,
  ) {
    const appointments = patientAppointments.map((ap) => ap.appointment)
    const windows = slot.isIndividual
      ? this.freeWindows(
          slot.startDate,
          slot.endDate,
          this.busyIntervals(slot, patientAppointments),
          duration(slot),
        )
      : [{ startDate: slot.startDate, endDate: slot.endDate }]
    const [best] = windows
      .map((w) => ({ ...w, rank: gapRank(w, appointments) }))
      .sort(byGapThenDate)
    return { ...slot, rank: 3 as number, ...best }
  }

  private selectPathway(
    optional: boolean,
    allowGaps: boolean,
    bounded: boolean,
    ...choice: Parameters<PatientDomain['selectValidPathway']>
  ) {
    return optional && !allowGaps
      ? this.selectWithoutGap(...choice, bounded)
      : this.selectValidPathway(...choice)
  }

  // Parcours réduit au choix qui ne laisse pas de trou ; 'gap' s'il ne reste que des trous.
  private selectWithoutGap(
    pathways: PathwayWithSlotsRepo[],
    enrollment: PathwayEnrollmentInput,
    patientAppointments: PatientAppointments,
    thematicDuration: SlotDuration,
    firstAppointmentOnly: boolean,
    startDate: Date,
    bounded: boolean,
  ): PathwayWithSlotsRepo | 'gap' | undefined {
    const startOfDay = earliestSlotStart(startDate, enrollment.startDate)
    const available = (slot: SlotWithSettingsAndAppointmentsRepo) =>
      this.isSlotAvailable(
        slot,
        enrollment.timeOfDay,
        patientAppointments,
        1,
        thematicDuration,
      )
    const place = (slot: SlotWithSettingsAndAppointmentsRepo) =>
      this.placed(slot, patientAppointments, thematicDuration)
    const candidates = pathways.flatMap((pathway) => {
      if (firstAppointmentOnly) {
        return pathway.slots
          .filter((s) => new Date(s.startDate) >= startOfDay && available(s))
          .map(place)
          .map((slot) => ({
            pathway: { ...pathway, slots: [slot] },
            rank: slot.rank,
            startDate: slot.startDate,
            endDate: slot.endDate,
          }))
      }
      if (!pathway.slots.every(available)) {
        return []
      }
      const slots = pathway.slots.map(place)
      const first = slots.reduce((a, b) => (a.startDate < b.startDate ? a : b))
      return [
        {
          pathway: { ...pathway, slots },
          // Le pire créneau du cycle donne son rang au cycle.
          rank: Math.max(...slots.map((s) => s.rank)),
          startDate: first.startDate,
          endDate: first.endDate,
        },
      ]
    })
    // ponytail: fenêtre fixe de 14 jours sans fin de parcours principal ; réglage par service si besoin.
    const limit = bounded
      ? Number.POSITIVE_INFINITY
      : Math.min(...candidates.map((c) => new Date(c.startDate).getTime())) +
        GAP_SEARCH_DAYS * 24 * 60 * 60 * 1000
    const [best] = candidates
      .filter((c) => new Date(c.startDate).getTime() <= limit)
      .sort(byGapThenDate)
    if (!best) {
      return undefined
    }
    return best.rank === 3 ? 'gap' : best.pathway
  }

  private async allThematics() {
    const [active, archived] = await Promise.all([
      this.thematicRepository.findAll(false),
      this.thematicRepository.findAll(true),
    ])
    return [...active, ...archived]
  }

  private async internalThematicIDs(): Promise<Set<string>> {
    return new Set(
      (await this.allThematics()).filter((t) => t.internal).map((t) => t.id),
    )
  }

  // Choisit le parcours où inscrire le patient pour ce tag, ou dit pourquoi aucun ne convient.
  // `patientID` absent : patient pas encore créé, donc sans prérequis ni rendez-vous.
  private canWriteClinical() {
    const { servicePermissions, establishmentRole } =
      this.tenantContext.current()
    return hasPermission(
      { servicePermissions, establishmentRole },
      'clinical:write',
    )
  }

  private async findPathwayForTag(
    patientID: string | null,
    patientAppointments: PatientAppointments,
    enrollment: PathwayEnrollmentInput,
    startDate: Date,
    // Optionnel borné : tous ses rendez-vous doivent finir avant cette date.
    notAfter: Date | null,
    // Optionnel : faux, un créneau qui laisse un trou dans la journée est refusé.
    allowGaps: boolean,
    // Aperçu : fins simulées des prérequis de la même demande (par templateID).
    preview?: { prerequisiteEnds: Map<string, Date> },
  ): Promise<
    | {
        pathway: PathwayWithSlotsRepo
        thematicDuration: SlotDuration
        firstAppointmentOnly: boolean
      }
    | { failure: EnrollmentResult['failedEnrollments'][number] }
  > {
    await this.assertThematicBelongsToTenant(enrollment)
    const thematicDuration = await this.resolveDuration(enrollment)

    const allTemplates = await this.pathwayTemplateRepository.findAll()
    const matchingTemplate = allTemplates.find(
      (t) => t.mainTag === enrollment.tag,
    )
    if (
      !preview &&
      matchingTemplate?.transmissionNotesRequired &&
      !enrollment.transmissionNotes?.trim() &&
      this.canWriteClinical()
    ) {
      return {
        failure: {
          slotTemplate: { id: enrollment.tag, name: enrollment.tag },
          reason: `Les notes de transmission sont obligatoires pour le parcours "${enrollment.tag}"`,
        },
      }
    }

    const firstAppointmentOnly = matchingTemplate?.firstAppointmentOnly ?? false

    // Trouver les parcours disponibles par tag
    const found = await this.pathwayRepository.findByTemplateTagWithFutureSlots(
      enrollment.tag,
      startDate,
    )
    const startOfDay = earliestSlotStart(startDate, enrollment.startDate)
    const firstSlotTime = (pathway: PathwayWithSlotsRepo) =>
      Math.min(
        ...pathway.slots.map((slot) => new Date(slot.startDate).getTime()),
      )
    // Créneaux verrouillés, supprimés ou internes ignorés (aperçu, choix et inscription), comme AppointmentDomain.create.
    // La date « au plus tôt » se compare aux créneaux, pas à Pathway.startDate : un cycle déjà commencé est écarté.
    const internalThematicIDs = await this.internalThematicIDs()
    const pathways = this.startingAfter(
      found.map((pathway) => ({
        ...pathway,
        slots: pathway.slots.filter(
          (slot) =>
            !slot.locked &&
            !slot.archivedAt &&
            !internalThematicIDs.has(slot.thematicId ?? ''),
        ),
      })),
      startOfDay,
      firstAppointmentOnly,
    ).sort((a, b) => firstSlotTime(a) - firstSlotTime(b))

    if (pathways.length === 0) {
      return {
        failure: {
          slotTemplate: { id: enrollment.tag },
          reason: `Aucun parcours disponible ou complet pour "${enrollment.tag}"`,
        },
      }
    }

    // Le parcours lui-même compte : un même parcours ajouté deux fois part après le précédent.
    const prerequisiteIDs = matchingTemplate
      ? [...matchingTemplate.prerequisiteIDs, matchingTemplate.id]
      : []
    const recordedEnd =
      patientID && prerequisiteIDs.length
        ? await this.appointmentRepository.findLastEndDateForPatient(
            patientID,
            prerequisiteIDs,
          )
        : null
    const ends = [
      recordedEnd,
      ...prerequisiteIDs.map((id) => preview?.prerequisiteEnds.get(id)),
    ].filter((d): d is Date => !!d)
    const notBefore = ends.length
      ? new Date(Math.max(...ends.map((d) => d.getTime())))
      : null
    const afterPrerequisites = notBefore
      ? this.startingAfter(pathways, notBefore, firstAppointmentOnly)
      : pathways

    if (afterPrerequisites.length === 0) {
      return {
        failure: {
          slotTemplate: { id: enrollment.tag, name: enrollment.tag },
          reason: `Aucun parcours "${enrollment.tag}" ne commence après la fin des parcours précédents (${dayjs(notBefore).format('DD/MM/YYYY HH:mm')})`,
        },
      }
    }

    const eligiblePathways = notAfter
      ? this.endingBefore(afterPrerequisites, notAfter, firstAppointmentOnly)
      : afterPrerequisites

    if (eligiblePathways.length === 0) {
      return {
        failure: {
          slotTemplate: { id: enrollment.tag, name: enrollment.tag },
          reason: `Aucun parcours "${enrollment.tag}" ne se termine avant la fin du parcours principal (${dayjs(notAfter).format('DD/MM/YYYY HH:mm')})`,
        },
      }
    }

    const validPathway = this.selectPathway(
      this.isOptional(enrollment, allTemplates),
      allowGaps,
      notAfter !== null,
      eligiblePathways,
      enrollment,
      patientAppointments,
      thematicDuration,
      firstAppointmentOnly,
      startDate,
    )

    if (validPathway === 'gap') {
      return {
        failure: {
          slotTemplate: { id: enrollment.tag, name: enrollment.tag },
          reason: `Échec d'inscription à traiter à la main : aucun créneau sans trou pour "${enrollment.tag}"`,
        },
      }
    }

    if (!validPathway) {
      return {
        failure: {
          slotTemplate: { id: enrollment.tag, name: enrollment.tag },
          reason: `Aucun parcours disponible ou complet pour "${enrollment.tag}"`,
        },
      }
    }

    return { pathway: validPathway, thematicDuration, firstAppointmentOnly }
  }

  // Traite l'inscription du patient pour un tag de parcours donné et retourne
  // soit une inscription réussie, soit un échec (jamais les deux).
  private async enrollPatientInTag(
    patient: PatientWithAppointmentsDomain,
    enrollment: PathwayEnrollmentInput,
    startDate: Date,
    notAfter: Date | null,
    allowGaps: boolean,
  ): Promise<{
    enrollment?: EnrollmentResult['enrollments'][number]
    failure?: EnrollmentResult['failedEnrollments'][number]
  }> {
    const found = await this.findPathwayForTag(
      patient.id,
      patient.appointmentPatients,
      enrollment,
      startDate,
      notAfter,
      allowGaps,
    )
    if ('failure' in found) {
      return { failure: found.failure }
    }
    const appointments = await this.enrollOnPathway(
      patient,
      found.pathway,
      enrollment,
      found.thematicDuration,
      found.firstAppointmentOnly,
      startDate,
    )
    return {
      enrollment: {
        slotTemplate: { id: enrollment.tag, name: enrollment.tag },
        appointments,
      },
    }
  }

  // Date du premier rendez-vous que chaque inscription obtiendrait, sans rien écrire. Comme à
  // l'inscription, les prérequis passent d'abord et leur fin simulée décale les parcours qui en dépendent.
  async previewEnrollments(
    pathways: PathwayEnrollmentInput[],
    patientID?: string,
    optionalsWithinPrincipal = false,
    optionalsAllowGaps = false,
  ): Promise<EnrollmentPreview[]> {
    const appointments: PatientAppointments = patientID
      ? [
          ...(await this.patientRepository.findByID(patientID))
            .appointmentPatients,
        ]
      : []
    const templates = await this.pathwayTemplateRepository.findAll()
    const prerequisiteEnds = new Map<string, Date>()
    const previews: EnrollmentPreview[] = []
    let span: PrincipalSpan = {}
    for (const enrollment of await this.orderByPrerequisites(pathways)) {
      const now = new Date()
      const startDate = await this.startDateOf(
        enrollment,
        templates,
        patientID ?? null,
        span.start,
        now,
      )
      const notAfter = optionalsWithinPrincipal
        ? await this.principalEndFor(
            enrollment,
            templates,
            patientID ?? null,
            span.end,
            now,
          )
        : null
      const { preview, end } = await this.previewEnrollment(
        enrollment,
        startDate,
        patientID ?? null,
        appointments,
        prerequisiteEnds,
        notAfter,
        optionalsAllowGaps,
      )
      span = this.principalSpanAfter(enrollment, templates, span, [
        { startDate: preview.startDate, endDate: end },
      ])
      previews[pathways.indexOf(enrollment)] = preview
    }
    return previews
  }

  private isOptional(
    enrollment: PathwayEnrollmentInput,
    templates: TemplateFlags[],
  ): boolean {
    return !!templates.find((t) => t.mainTag === enrollment.tag)?.optional
  }

  private earliest(a: Date | undefined, b: Date): Date {
    return a && a < b ? a : b
  }

  // Début et fin des parcours principaux déjà traités dans la demande.
  private principalSpanAfter(
    enrollment: PathwayEnrollmentInput,
    templates: TemplateFlags[],
    span: PrincipalSpan,
    appointments: { startDate?: Date | null; endDate?: Date | null }[],
  ): PrincipalSpan {
    if (this.isOptional(enrollment, templates)) {
      return span
    }
    return appointments.reduce<PrincipalSpan>(
      ({ start, end }, a) => ({
        start: a.startDate
          ? this.earliest(start, new Date(a.startDate))
          : start,
        end: a.endDate && (!end || end < a.endDate) ? new Date(a.endDate) : end,
      }),
      span,
    )
  }

  // Fin du parcours principal qui borne un optionnel : celui de la demande, sinon celui en cours.
  private async principalEndFor(
    enrollment: PathwayEnrollmentInput,
    templates: TemplateFlags[],
    patientID: string | null,
    principalEnd: Date | undefined,
    now: Date,
  ): Promise<Date | null> {
    if (!this.isOptional(enrollment, templates)) {
      return null
    }
    const end =
      principalEnd ??
      (patientID
        ? await this.appointmentRepository.findLastEndDateForPatient(
            patientID,
            templates.filter((t) => !t.optional).map((t) => t.id),
          )
        : null)
    return end && end > now ? end : null
  }

  // Sans date saisie, un parcours optionnel part au début du premier parcours principal :
  // celui de la demande, sinon celui où le patient est déjà inscrit.
  private async startDateOf(
    enrollment: PathwayEnrollmentInput,
    templates: TemplateFlags[],
    patientID: string | null,
    principalStart: Date | undefined,
    fallback: Date,
  ): Promise<Date> {
    if (enrollment.startDate) {
      return enrollment.startDate
    }
    if (!this.isOptional(enrollment, templates)) {
      return fallback
    }
    const start =
      principalStart ??
      (patientID
        ? await this.appointmentRepository.findFirstStartDateForPatient(
            patientID,
            templates.filter((t) => !t.optional).map((t) => t.id),
            fallback,
          )
        : null)
    return start && start > fallback ? start : fallback
  }

  private async previewEnrollment(
    enrollment: PathwayEnrollmentInput,
    startDate: Date,
    patientID: string | null,
    appointments: PatientAppointments,
    prerequisiteEnds: Map<string, Date>,
    notAfter: Date | null,
    allowGaps: boolean,
  ): Promise<{ preview: EnrollmentPreview; end?: Date }> {
    const found = await this.findPathwayForTag(
      patientID,
      appointments,
      enrollment,
      startDate,
      notAfter,
      allowGaps,
      { prerequisiteEnds },
    ).catch((error) => {
      const { reason, logLine } = describeEnrollmentFailure(
        `(aperçu) au parcours avec tag "${enrollment.tag}"`,
        error,
      )
      this.logger.error(logLine)
      return { failure: { slotTemplate: { id: enrollment.tag }, reason } }
    })
    if ('failure' in found) {
      return {
        preview: {
          tag: enrollment.tag,
          startDate: null,
          from: startDate,
          reason: found.failure.reason,
        },
      }
    }
    const startOfDay = earliestSlotStart(startDate, enrollment.startDate)
    const slots = [...found.pathway.slots]
      .sort(
        (a, b) =>
          new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
      )
      .filter(
        (slot) =>
          !found.firstAppointmentOnly ||
          (new Date(slot.startDate) >= startOfDay &&
            this.isSlotAvailable(
              slot,
              enrollment.timeOfDay,
              appointments,
              1,
              found.thematicDuration,
            )),
      )
    const taken = found.firstAppointmentOnly ? slots.slice(0, 1) : slots
    // Les parcours suivants de la demande voient ces rendez-vous simulés.
    appointments.push(...taken.map((appointment) => ({ appointment })))
    // ponytail: fin du créneau, pas du rendez-vous ; un créneau individuel peut finir un peu plus tard.
    const end = Math.max(
      ...taken.map((slot) => new Date(slot.endDate).getTime()),
    )
    const { templateID } = found.pathway
    const previous = templateID && prerequisiteEnds.get(templateID)
    if (templateID && taken.length && (!previous || previous.getTime() < end)) {
      prerequisiteEnds.set(templateID, new Date(end))
    }
    return {
      preview: {
        tag: enrollment.tag,
        startDate: taken[0] ? new Date(taken[0].startDate) : null,
        from: startDate,
        ...(found.firstAppointmentOnly
          ? { thematicID: taken[0]?.thematicId ?? null }
          : { remainingPlaces: this.remainingPlaces(taken) }),
      },
      end: taken.length ? new Date(end) : undefined,
    }
  }

  // Places du créneau multiple le plus rempli ; null si aucun n'a de capacité.
  private remainingPlaces(
    slots: SlotWithSettingsAndAppointmentsRepo[],
  ): number | null {
    const places = slots
      .filter((slot) => !slot.isIndividual && slot.capacity)
      .map((slot) => {
        const capacity = slot.capacity ?? 0
        return slot.appointments.length
          ? slot.appointments.reduce(
              (sum, a) =>
                sum +
                Math.max(0, capacity - (a.appointmentPatients?.length ?? 0)),
              0,
            )
          : capacity
      })
    return places.length ? Math.min(...places) : null
  }

  // Parcours entier après la date ; en mode « premier créneau », seuls les créneaux après elle.
  private startingAfter(
    pathways: PathwayWithSlotsRepo[],
    notBefore: Date,
    firstAppointmentOnly: boolean,
  ): PathwayWithSlotsRepo[] {
    const isAfter = (slot: { startDate: Date }) =>
      new Date(slot.startDate) >= notBefore
    if (!firstAppointmentOnly) {
      return pathways.filter(
        (pathway) => pathway.slots.length > 0 && pathway.slots.every(isAfter),
      )
    }
    return pathways
      .map((pathway) => ({ ...pathway, slots: pathway.slots.filter(isAfter) }))
      .filter((pathway) => pathway.slots.length > 0)
  }

  // Miroir de startingAfter : parcours entier fini avant la date, ou ses seuls créneaux finis avant.
  private endingBefore(
    pathways: PathwayWithSlotsRepo[],
    notAfter: Date,
    firstAppointmentOnly: boolean,
  ): PathwayWithSlotsRepo[] {
    const isBefore = (slot: { endDate: Date }) =>
      new Date(slot.endDate) <= notAfter
    if (!firstAppointmentOnly) {
      return pathways.filter((pathway) => pathway.slots.every(isBefore))
    }
    return pathways
      .map((pathway) => ({ ...pathway, slots: pathway.slots.filter(isBefore) }))
      .filter((pathway) => pathway.slots.length > 0)
  }

  // Les parcours prérequis passent avant ceux qui en dépendent.
  private async orderByPrerequisites<T extends PathwayEnrollmentInput>(
    enrollments: T[],
  ): Promise<T[]> {
    // Échec relevé et journalisé par inscription dans enrollPatientInTag.
    const templates = await this.pathwayTemplateRepository
      .findAll()
      .catch(() => [])
    const prerequisitesOf = (e: PathwayEnrollmentInput) =>
      templates.find((t) => t.mainTag === e.tag)?.prerequisiteIDs ?? []
    const idOf = (e: PathwayEnrollmentInput) =>
      templates.find((t) => t.mainTag === e.tag)?.id
    // Les principaux avant les optionnels, qui partent de leur début.
    const remaining = [...enrollments].sort(
      (a, b) =>
        Number(this.isOptional(a, templates)) -
        Number(this.isOptional(b, templates)),
    )
    const ordered: T[] = []
    while (remaining.length > 0) {
      const ready = remaining.findIndex(
        (e) =>
          !prerequisitesOf(e).some((id) =>
            remaining.some((r) => idOf(r) === id),
          ),
      )
      ordered.push(...remaining.splice(Math.max(ready, 0), 1))
    }
    return ordered
  }

  private async processEnrollments(
    patient: PatientWithAppointmentsDomain,
    pathwayTemplates: EnrollPatientInPathwaysInput['pathways'],
    defaultStartDate: Date | undefined,
    userID: string,
    optionalsWithinPrincipal = false,
    optionalsAllowGaps = false,
  ): Promise<EnrollmentResult> {
    // Passage unique de l'inscription : le sous-dossier doit exister avant tout `EnrollmentIssue` (clé
    // étrangère vers PatientServiceFile).
    await this.patientServiceFileDomain.ensureExists(patient.id)

    const enrollments: EnrollmentResult['enrollments'] = []
    const appointmentIds: string[] = []
    const failures: {
      failure: EnrollmentResult['failedEnrollments'][number]
      startDate: Date
    }[] = []
    let currentPatient = patient
    let span: PrincipalSpan = {}
    const templates = await this.pathwayTemplateRepository
      .findAll()
      .catch(() => [])

    for (const enrollment of await this.orderByPrerequisites(
      pathwayTemplates,
    )) {
      let startDate = enrollment.startDate ?? defaultStartDate ?? new Date()
      try {
        startDate = await this.startDateOf(
          enrollment,
          templates,
          patient.id,
          span.start,
          startDate,
        )
        const notAfter = optionalsWithinPrincipal
          ? await this.principalEndFor(
              enrollment,
              templates,
              patient.id,
              span.end,
              new Date(),
            )
          : null
        const outcome = await this.enrollPatientInTag(
          currentPatient,
          enrollment,
          startDate,
          notAfter,
          optionalsAllowGaps,
        )
        if (outcome.enrollment) {
          span = this.principalSpanAfter(
            enrollment,
            templates,
            span,
            outcome.enrollment.appointments.filter((a) => a.success),
          )
          enrollments.push(outcome.enrollment)
          appointmentIds.push(
            ...outcome.enrollment.appointments.flatMap((a) =>
              a.success && a.id ? [a.id] : [],
            ),
          )
          // Recharger les rendez-vous du patient pour que les parcours
          // suivants de la même requête voient ceux qui viennent d'être créés.
          currentPatient = await this.patientRepository.findByID(patient.id)
        }
        if (outcome.failure) {
          failures.push({ failure: outcome.failure, startDate })
        }
      } catch (error) {
        const { reason, logLine } = describeEnrollmentFailure(
          `au parcours avec tag "${enrollment.tag}"`,
          error,
        )
        this.logger.error(logLine)
        failures.push({
          failure: { slotTemplate: { id: enrollment.tag }, reason },
          startDate,
        })
      }
    }

    if (failures.length > 0) {
      await this.enrollmentIssueRepository.create(
        patient.id,
        failures.map(({ failure, startDate }) => ({
          pathwayTemplateID: failure.slotTemplate.id,
          pathwayName: failure.slotTemplate.name,
          reason: failure.reason,
          startDate,
        })),
      )
    }

    this.appEventBus.emit('patient.enrolled', {
      userID,
      patientId: patient.id,
      detail: enrollments.length
        ? `parcours ${enrollments.map((e) => e.slotTemplate.name ?? e.slotTemplate.id).join(', ')}`
        : undefined,
    })

    if (appointmentIds.length > 0) {
      this.notificationDispatcher.enrolled(userID, patient.id, appointmentIds)
    }

    return {
      patient: await this.patientRepository.findByID(patient.id),
      enrollments,
      failedEnrollments: failures.map((f) => f.failure),
    }
  }

  private isSlotAvailable(
    slot: SlotWithSettingsAndAppointmentsRepo,
    timeOfDay: TimeOfDay,
    patientAppointments: PatientAppointments,
    maxCapacity = 1,
    appointmentDuration: SlotDuration,
  ): boolean {
    const slotStart = dayjs(slot.startDate)
    const slotEnd = dayjs(slot.endDate)
    const slotHour = slotStart.hour()

    if (
      (timeOfDay === timeOfDaySchema.enum.MORNING && slotHour >= 13) ||
      (timeOfDay === timeOfDaySchema.enum.AFTERNOON && slotHour < 13)
    ) {
      return false
    }

    // Créneau individuel : disponible s'il reste une sous-fenêtre libre en
    // tenant compte des rendez-vous du créneau et de ceux du patient.
    if (slot.isIndividual) {
      const nextSlot = this.getNextAvailableAppointment(
        slotStart.toDate(),
        slotEnd.toDate(),
        this.busyIntervals(slot, patientAppointments),
        appointmentDuration(slot),
      )
      return nextSlot !== null
    }

    // Créneau multiple : le rendez-vous occupe tout le créneau, il ne doit
    // chevaucher aucun rendez-vous du patient.
    const overlapsPatient = patientAppointments.some((patientAppointment) => {
      const appointment = patientAppointment.appointment
      const appointmentStart = dayjs(appointment.startDate)
      const appointmentEnd = dayjs(appointment.endDate)
      return (
        slotStart.isBefore(appointmentEnd) && slotEnd.isAfter(appointmentStart)
      )
    })
    if (overlapsPatient) {
      return false
    }

    if (slot.appointments && slot.appointments.length > 0) {
      const allFull = slot.appointments.every(
        (appointment) =>
          (appointment.appointmentPatients?.length ?? 0) >=
          (slot.capacity ?? maxCapacity),
      )
      if (allFull) {
        return false
      }
    }

    return true
  }

  private isPathwayAvailable(
    slots: SlotWithSettingsAndAppointmentsRepo[],
    timeOfDay: TimeOfDay,
    patientAppointments: PatientAppointments,
    maxCapacity = 1,
    appointmentDuration: SlotDuration,
  ): boolean {
    return slots.every((slot) =>
      this.isSlotAvailable(
        slot,
        timeOfDay,
        patientAppointments,
        maxCapacity,
        appointmentDuration,
      ),
    )
  }

  // Inscrit le patient sur un créneau donné et retourne les rendez-vous
  // produits (0 ou 1). En mode firstAppointmentOnly, un créneau individuel
  // sans place disponible ne produit pas d'échec (retourne un tableau vide).
  private async enrollInSlot(
    slot: SlotWithSettingsAndAppointmentsRepo,
    patient: PatientWithAppointmentsDomain,
    options: {
      type?: AppointmentType
      transmissionNotes?: string
      convocationSent?: boolean
      appointmentDuration: SlotDuration
      firstAppointmentOnly: boolean
      subThematic?: SubThematicEntityRepo
    },
  ): Promise<EnrollmentAppointment[]> {
    const {
      type,
      transmissionNotes,
      convocationSent,
      appointmentDuration,
      firstAppointmentOnly,
      subThematic,
    } = options
    // Un rendez-vous créé ne porte la sous-thématique que si elle est rattachée à la thématique du créneau.
    const subThematicId = subThematic?.thematics.some(
      (t) => t.id === slot.thematicId,
    )
      ? subThematic.id
      : undefined

    if (slot.isIndividual) {
      const nextSlot = this.getNextAvailableAppointment(
        slot.startDate,
        slot.endDate,
        this.busyIntervals(slot, patient.appointmentPatients),
        appointmentDuration(slot),
      )
      if (!nextSlot) {
        return firstAppointmentOnly
          ? []
          : [
              {
                success: false,
                error: `Erreur lors de l'inscription au créneau du ${slot.startDate}`,
              },
            ]
      }
      const appointment = await this.appointmentRepository.create({
        startDate: nextSlot.startDate,
        endDate: nextSlot.endDate,
        type,
        subThematicId,
        slotID: slot.id,
        patientIDs: [patient.id],
        transmissionNotes,
        convocationSent,
      })
      return [
        {
          id: appointment.id,
          startDate: appointment.startDate,
          endDate: appointment.endDate,
          success: true,
        },
      ]
    }

    // Créneau multiple : rejoindre un rendez-vous existant avec de la place,
    // sinon en créer un nouveau.
    const existingAppointment = slot.appointments.find((apt) => {
      const currentCapacity = apt.appointmentPatients?.length || 0
      const maxCapacity = slot.capacity || Number.POSITIVE_INFINITY
      return currentCapacity < maxCapacity
    })

    if (existingAppointment) {
      await this.appointmentRepository.addPatientToAppointment({
        appointmentID: existingAppointment.id,
        patientID: patient.id,
        transmissionNotes,
        convocationSent,
      })
      return [
        {
          id: existingAppointment.id,
          startDate: existingAppointment.startDate,
          endDate: existingAppointment.endDate,
          success: true,
        },
      ]
    }

    const appointment = await this.appointmentRepository.create({
      startDate: slot.startDate,
      endDate: slot.endDate,
      type,
      subThematicId,
      slotID: slot.id,
      patientIDs: [patient.id],
      transmissionNotes,
      convocationSent,
    })
    return [
      {
        id: appointment.id,
        startDate: appointment.startDate,
        endDate: appointment.endDate,
        success: true,
      },
    ]
  }

  private async enrollOnPathway(
    patient: PatientWithAppointmentsDomain,
    pathway: PathwayWithSlotsRepo,
    pathwayTemplate: PathwayEnrollmentInput,
    appointmentDuration: SlotDuration,
    firstAppointmentOnly = false,
    enrollmentDate?: Date,
  ): Promise<EnrollmentAppointment[]> {
    const {
      type,
      transmissionNotes,
      convocationSent,
      timeOfDay,
      subThematicID,
    } = pathwayTemplate
    const subThematic = subThematicID
      ? await this.subThematicRepository.findByID(subThematicID)
      : undefined
    let slots = [...pathway.slots].sort(
      (a, b) =>
        new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
    )

    // En mode firstAppointmentOnly, ne considérer que les slots futurs qui
    // respectent le moment de la journée et ne chevauchent pas les rendez-vous
    // existants du patient (le parcours a été choisi parce qu'au moins un de
    // ses slots convient, pas forcément le premier).
    if (firstAppointmentOnly && enrollmentDate) {
      const startOfDay = earliestSlotStart(
        enrollmentDate,
        pathwayTemplate.startDate,
      )
      slots = slots.filter(
        (slot) =>
          new Date(slot.startDate) >= startOfDay &&
          this.isSlotAvailable(
            slot,
            timeOfDay,
            patient.appointmentPatients,
            1,
            appointmentDuration,
          ),
      )
    }

    const enrollmentAppointments: EnrollmentAppointment[] = []

    for (const slot of slots) {
      try {
        const slotAppointments = await this.enrollInSlot(slot, patient, {
          type,
          transmissionNotes,
          convocationSent,
          appointmentDuration,
          firstAppointmentOnly,
          subThematic,
        })
        enrollmentAppointments.push(...slotAppointments)

        // En mode firstAppointmentOnly, on s'arrête au premier créneau réussi.
        if (firstAppointmentOnly && slotAppointments.some((a) => a.success)) {
          return enrollmentAppointments
        }
      } catch (error) {
        // Jamais de catch muet : même traitement que les autres échecs d'inscription.
        const { reason, logLine } = describeEnrollmentFailure(
          `au créneau du ${slot.startDate}`,
          error,
        )
        this.logger.error(logLine)
        enrollmentAppointments.push({
          success: false,
          error: reason,
        })
      }
    }

    return enrollmentAppointments
  }

  // Intervalles à éviter dans un créneau individuel : les rendez-vous déjà
  // pris dans le créneau (tous patients) et les rendez-vous du patient
  // (parcours multiples, autres créneaux).
  private busyIntervals(
    slot: SlotWithSettingsAndAppointmentsRepo,
    patientAppointments: PatientAppointments,
  ): { startDate: Date; endDate: Date }[] {
    return [
      ...slot.appointments,
      ...patientAppointments.map((ap) => ap.appointment),
    ]
  }

  // Tranches libres calées sur la durée depuis le début du créneau : pas de trou entre deux rendez-vous.
  private freeWindows(
    slotStart: Date,
    slotEnd: Date,
    existingAppointments: Interval[],
    durationMinutes = 30,
  ): Interval[] {
    const windows: Interval[] = []
    const slotEndDayjs = dayjs(slotEnd)
    for (
      let start = dayjs(slotStart);
      !start.add(durationMinutes, 'minute').isAfter(slotEndDayjs);
      start = start.add(durationMinutes, 'minute')
    ) {
      const end = start.add(durationMinutes, 'minute')
      const collides = existingAppointments.some(
        (appointment) =>
          start.isBefore(appointment.endDate) &&
          end.isAfter(appointment.startDate),
      )
      if (!collides) {
        windows.push({ startDate: start.toDate(), endDate: end.toDate() })
      }
    }
    return windows
  }

  private getNextAvailableAppointment(
    ...args: Parameters<PatientDomain['freeWindows']>
  ) {
    return this.freeWindows(...args)[0] ?? null
  }
}

export { PatientDomain }
