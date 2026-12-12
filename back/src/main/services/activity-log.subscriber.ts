import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'

import type { IocContainer } from '../types/application/ioc'
import type { ActivityLogRepositoryInterface } from '../types/infra/orm/repositories/activityLog.repository.interface'
import type { PathwayRestoreData } from '../types/infra/orm/repositories/pathway.repository.interface'
import type { UserRepositoryInterface } from '../types/infra/orm/repositories/user.repository.interface'
import type { Logger } from '../types/utils/logger'
import type { TenantContextInterface } from '../types/utils/tenant-context'
import type { AppEventBus } from '../utils/app-event-bus'

dayjs.extend(utc)

type Personne = {
  firstName: string | null
  lastName: string | null
  email?: string | null
}
const nom = (p: Personne) =>
  [p.lastName, p.firstName].filter(Boolean).join(' ') || p.email || '—'

// Les operations de gestion des membres partagent la meme forme de charge
// utile : une seule boucle suffit a les journaliser toutes.
const MEMBER_ACTIONS = [
  'member.added',
  'member.updated',
  'member.removed',
  'member.deactivated',
  'member.reactivated',
  'member.accountCreated',
  'member.accessLinkReissued',
  // Memes charge utile et entite visee, ecrites depuis le contexte d'un service.
  'serviceMember.added',
  'serviceMember.accountCreated',
  'serviceMember.updated',
  'serviceMember.removed',
] as const

const ROLE_ACTIONS = [
  'role.created',
  'role.updated',
  'role.archived',
  'role.restored',
] as const

const PLANNING_ACTIONS = [
  'planning.created',
  'planning.updated',
  'planning.deleted',
  'planning.restored',
] as const

class ActivityLogSubscriber {
  private readonly appEventBus: AppEventBus
  private readonly activityLogRepository: ActivityLogRepositoryInterface
  private readonly userRepository: UserRepositoryInterface
  private readonly logger: Logger
  private readonly tenantContext: TenantContextInterface
  private readonly notificationDispatcher: IocContainer['notificationDispatcher']
  private readonly patientRepository: IocContainer['patientRepository']
  private readonly appointmentRepository: IocContainer['appointmentRepository']
  private readonly diagnosticEducatifRepository: IocContainer['diagnosticEducatifRepository']
  private readonly membershipRepository: IocContainer['membershipRepository']
  private readonly slotRepository: IocContainer['slotRepository']
  private readonly thematicRepository: IocContainer['thematicRepository']
  private readonly pathwayRepository: IocContainer['pathwayRepository']
  private readonly pathwayTemplateRepository: IocContainer['pathwayTemplateRepository']

  constructor({
    appEventBus,
    activityLogRepository,
    userRepository,
    logger,
    tenantContext,
    notificationDispatcher,
    patientRepository,
    appointmentRepository,
    diagnosticEducatifRepository,
    membershipRepository,
    slotRepository,
    pathwayRepository,
    pathwayTemplateRepository,
    thematicRepository,
  }: IocContainer) {
    this.appEventBus = appEventBus
    this.activityLogRepository = activityLogRepository
    this.userRepository = userRepository
    this.logger = logger
    this.tenantContext = tenantContext
    this.notificationDispatcher = notificationDispatcher
    this.patientRepository = patientRepository
    this.appointmentRepository = appointmentRepository
    this.diagnosticEducatifRepository = diagnosticEducatifRepository
    this.membershipRepository = membershipRepository
    this.slotRepository = slotRepository
    this.pathwayRepository = pathwayRepository
    this.thematicRepository = thematicRepository
    this.pathwayTemplateRepository = pathwayTemplateRepository
    this.#subscribe()
  }

  #subscribe(): void {
    this.appEventBus.on('patient.created', (p) =>
      this.#log('patient.created', 'patient', p.userID, p.patientId, p.detail),
    )
    this.appEventBus.on('patient.updated', (p) =>
      this.#log('patient.updated', 'patient', p.userID, p.patientId, p.detail),
    )
    this.appEventBus.on('patient.deleted', (p) =>
      this.#log('patient.deleted', 'patient', p.userID, p.patientId, p.detail),
    )
    this.appEventBus.on('patient.enrolled', (p) =>
      this.#log('patient.enrolled', 'patient', p.userID, p.patientId, p.detail),
    )
    this.appEventBus.on('patient.removedFromPathway', (p) =>
      this.#log(
        'patient.removedFromPathway',
        'patient',
        p.userID,
        p.patientId,
        p.detail,
      ),
    )
    this.appEventBus.on('diagnostic.created', (p) =>
      this.#log(
        'diagnostic.created',
        'diagnostic',
        p.userID,
        p.diagnosticId,
        p.detail,
      ),
    )
    this.appEventBus.on('diagnostic.updated', (p) =>
      this.#log(
        'diagnostic.updated',
        'diagnostic',
        p.userID,
        p.diagnosticId,
        p.detail,
      ),
    )
    this.appEventBus.on('appointment.created', (p) =>
      this.#log(
        'appointment.created',
        'appointment',
        p.userID,
        p.appointmentId,
        p.detail,
      ),
    )
    this.appEventBus.on('appointment.updated', (p) =>
      this.#log(
        'appointment.updated',
        'appointment',
        p.userID,
        p.appointmentId,
        p.detail,
      ),
    )
    for (const action of MEMBER_ACTIONS) {
      this.appEventBus.on(action, (p) =>
        this.#log(action, 'member', p.userID, p.membershipId, p.detail),
      )
    }
    for (const action of ROLE_ACTIONS) {
      this.appEventBus.on(action, (p) =>
        this.#log(action, 'role', p.userID, p.roleId, p.detail),
      )
    }
    for (const action of PLANNING_ACTIONS) {
      this.appEventBus.on(action, async (p) => {
        // Lu avant tout await : un administrateur ne prévient personne.
        const store = this.tenantContext.peek()
        const isAdmin =
          store?.kind === 'tenant' && store.tenant.establishmentRole === 'ADMIN'
        const recorded = await this.#record(
          action,
          p.entityType,
          p.userID,
          p.entityID,
          p.detail,
          p.restoreData,
        )
        if (recorded && !isAdmin) {
          this.notificationDispatcher.planningChanged({
            actorId: p.userID,
            activityLogId: recorded.id,
            action,
            entityType: p.entityType,
            detail: recorded.detail,
            date: p.date ? new Date(p.date).toISOString().slice(0, 10) : null,
          })
        }
      })
    }
    // Réémission et suppression par le super-admin, `entityType: 'user'`. La route n'a aucun contexte et ActivityLog est
    // un modèle d'établissement : sans `runAsSystem` l'écriture serait refusée puis avalée. La ligne porte
    // alors `establishmentId: null`, lisible par `GET /super-admin/access-log`. `runAsSystem` n'entoure
    // que cette souscription, pour ne pas masquer une vraie perte de contexte ailleurs.
    // `findIdentity` : seulement les deux colonnes utiles (activity-log.subscriber.test.ts).
    for (const action of ['user.accessLinkReissued', 'user.deleted'] as const) {
      this.appEventBus.on(action, (p) =>
        this.tenantContext.runAsSystem(async () => {
          await this.#log(action, 'user', p.userID, p.targetUserId, p.detail)
        }),
      )
    }
  }

  // Les journaux hors planning n'attendent pas d'identifiant.
  async #log(
    action: string,
    entityType: string,
    userID: string,
    entityID: string,
    complement?: string,
    restoreData?: Record<string, unknown>,
  ): Promise<void> {
    await this.#record(
      action,
      entityType,
      userID,
      entityID,
      complement,
      restoreData,
    )
  }

  async #record(
    action: string,
    entityType: string,
    userID: string,
    entityID: string,
    complement?: string,
    restoreData?: Record<string, unknown>,
  ): Promise<{ id: string; detail: string | null } | null> {
    try {
      // `findIdentity`, pas `findByID` : l'arbre des appartenances est refusé sous tenant, et le `.catch`
      // ci-dessous avalerait le refus en laissant l'auteur à `null` (activity-log-auteur.test.ts).
      const user = await this.userRepository
        .findIdentity(userID)
        .catch(() => null)
      const entite = await this.#decrire(
        entityType,
        entityID,
        restoreData,
      ).catch(() => null)
      const detail = [entite, complement].filter(Boolean).join(', ') || null
      const { id } = await this.activityLogRepository.create({
        userID,
        userFirstName: user?.firstName ?? null,
        userLastName: user?.lastName ?? null,
        action,
        entityType,
        entityID,
        detail,
        restoreData,
      })
      return { id, detail }
    } catch (err) {
      // Seule la classe de l'erreur : le message Prisma recopie le `data`, noms compris.
      const errorClass =
        err instanceof Error ? err.constructor.name : typeof err
      this.logger.error(`ActivityLog: failed to log ${action} [${errorClass}]`)
      return null
    }
  }

  // L'entite visee, lue juste apres l'action, sous le meme contexte de tenant. Rejette si elle
  // n'existe plus : l'evenement porte alors son nom dans `detail`.
  async #decrire(
    entityType: string,
    entityID: string,
    restoreData?: Record<string, unknown>,
  ): Promise<string | null> {
    switch (entityType) {
      case 'patient':
        return nom(await this.patientRepository.findByID(entityID))
      case 'diagnostic': {
        const diag = await this.diagnosticEducatifRepository.findByID(entityID)
        return nom(await this.patientRepository.findByID(diag.patientId))
      }
      case 'appointment': {
        const rdv = await this.appointmentRepository.findByID(entityID)
        return [
          rdv.appointmentPatients.map((ap) => nom(ap.patient)).join(', '),
          dayjs.utc(rdv.startDate).format('DD/MM/YYYY à HH:mm'),
          rdv.subThematic?.name,
        ]
          .filter(Boolean)
          .join(', ')
      }
      case 'member': {
        const membre = await this.membershipRepository.findByID(entityID)
        const affectation = this.tenantContext.current().serviceId
          ? await this.membershipRepository.findServiceMemberByMembership(
              entityID,
            )
          : null
        return affectation
          ? `${nom(membre.user)} (${affectation.role.name})`
          : nom(membre.user)
      }
      case 'slot': {
        const slot = await this.slotRepository.findByID(entityID)
        return [
          dayjs.utc(slot.startDate).format('DD/MM/YYYY à HH:mm'),
          slot.thematicId
            ? (await this.thematicRepository.findByID(slot.thematicId)).name
            : null,
        ]
          .filter(Boolean)
          .join(', ')
      }
      case 'pathway': {
        // Un parcours supprimé n'existe plus : ce que la restauration garde le décrit.
        const pathway =
          (restoreData as PathwayRestoreData | undefined)?.pathway ??
          (await this.pathwayRepository.findByID(entityID))
        const modele = pathway.templateID
          ? (await this.pathwayTemplateRepository.findByID(pathway.templateID))
              .name
          : 'Parcours'
        return `${modele}, ${dayjs.utc(pathway.startDate).format('DD/MM/YYYY')}`
      }
      default:
        return null
    }
  }
}

export { ActivityLogSubscriber }
