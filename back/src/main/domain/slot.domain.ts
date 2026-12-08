import type { IocContainer } from '../types/application/ioc'
import type {} from '../types/domain/appointment.domain.interface'
import type { NotificationDispatcherInterface } from '../types/domain/notification-dispatcher.interface'
import type {
  SlotCreateEntityDomain,
  SlotDateRangeDomain,
  SlotDomainInterface,
  SlotDTODomain,
  SlotEntityDomain,
  SlotUpdateEntityDomain,
} from '../types/domain/slot.domain.interface'
import type { LocationRepositoryInterface } from '../types/infra/orm/repositories/location.repository.interface'
import type { SlotRepositoryInterface } from '../types/infra/orm/repositories/slot.repository.interface'
import type { ThematicRepositoryInterface } from '../types/infra/orm/repositories/thematic.repository.interface'
import type { AppEventBus } from '../utils/app-event-bus'
import {
  type ConflictSlot,
  detectConflicts,
  type PlanningConflict,
} from '../utils/planning-conflicts'

class SlotDomain implements SlotDomainInterface {
  private readonly slotRepository: SlotRepositoryInterface
  private readonly notificationDispatcher: NotificationDispatcherInterface
  private readonly appEventBus: AppEventBus
  private readonly locationRepository: LocationRepositoryInterface
  private readonly thematicRepository: ThematicRepositoryInterface

  constructor({
    slotRepository,
    notificationDispatcher,
    appEventBus,
    locationRepository,
    thematicRepository,
  }: IocContainer) {
    this.appEventBus = appEventBus
    this.locationRepository = locationRepository
    this.thematicRepository = thematicRepository
    this.slotRepository = slotRepository
    this.notificationDispatcher = notificationDispatcher
  }

  findAll(dateRange?: SlotDateRangeDomain): Promise<SlotDTODomain[]> {
    return this.slotRepository.findAll(dateRange)
  }

  findByID(slotID: string): Promise<SlotDTODomain> {
    return this.slotRepository.findByID(slotID)
  }

  async findConflicts(dateRange: {
    from: Date
    to: Date
  }): Promise<PlanningConflict[]> {
    return detectConflicts(await this.slotRepository.findAll(dateRange))
  }

  // Fenêtre du créneau élargie à ses rendez-vous : déplacer un créneau ne déplace pas ses rendez-vous.
  async conflictsOf(
    slotOrID: string | ConflictSlot,
  ): Promise<PlanningConflict[]> {
    const slot =
      typeof slotOrID === 'string'
        ? await this.slotRepository.findByID(slotOrID)
        : slotOrID
    const intervals = [slot, ...slot.appointments]
    const conflicts = await this.findConflicts({
      from: new Date(Math.min(...intervals.map((i) => i.startDate.getTime()))),
      to: new Date(Math.max(...intervals.map((i) => i.endDate.getTime()))),
    })
    return conflicts.filter((conflict) => conflict.slotIDs.includes(slot.id))
  }

  // Salle et thématique sont des clés simples, sans service : on vérifie qu'elles sont du
  // service courant en les relisant par leur repository filtré (404 sinon).
  async #assertReferences(params: {
    locationID?: unknown
    thematicId?: unknown
  }): Promise<void> {
    if (typeof params.locationID === 'string') {
      await this.locationRepository.findByID(params.locationID)
    }
    if (typeof params.thematicId === 'string') {
      await this.thematicRepository.findByID(params.thematicId)
    }
  }

  async create(
    slotCreateParams: SlotCreateEntityDomain,
    copiedFromSlotID?: string,
  ): Promise<SlotDTODomain> {
    await this.#assertReferences(slotCreateParams)
    return this.slotRepository.create(slotCreateParams, copiedFromSlotID)
  }

  async update(
    slotID: string,
    slotUpdateParams: SlotUpdateEntityDomain,
    userID: string,
  ): Promise<SlotDTODomain> {
    await this.#assertReferences(slotUpdateParams)
    const before = await this.slotRepository.findByID(slotID)
    const archiving = Boolean(slotUpdateParams.archivedAt) && !before.archivedAt
    const snapshots = archiving
      ? await this.notificationDispatcher.snapshot(
          before.appointments.map((a) => a.id),
        )
      : []
    const after = await this.slotRepository.update(slotID, slotUpdateParams)
    const restoring = Boolean(before.archivedAt) && !after.archivedAt
    this.#emit(
      archiving ? 'deleted' : restoring ? 'restored' : 'updated',
      userID,
      slotID,
      after.startDate,
    )
    if (archiving) {
      this.notificationDispatcher.cancelled(userID, snapshots)
      return after
    }
    const timeChanged = before.startDate.getTime() !== after.startDate.getTime()
    const roomChanged = before.locationID !== after.locationID
    if (timeChanged || roomChanged) {
      for (const a of after.appointments.filter(
        (x) => x.appointmentPatients.length > 0,
      )) {
        this.notificationDispatcher.moved(
          userID,
          a.id,
          {
            startDate: before.startDate,
            locationName: before.location?.name ?? null,
          },
          { startDate: after.startDate },
        )
      }
    }
    return after
  }

  async delete(slotID: string, userID: string): Promise<SlotEntityDomain> {
    const before = await this.slotRepository.findByID(slotID)
    const snapshots = await this.notificationDispatcher.snapshot(
      before.appointments.map((a) => a.id),
    )
    const archived = await this.slotRepository.update(slotID, {
      archivedAt: new Date(),
    })
    this.notificationDispatcher.cancelled(userID, snapshots)
    this.#emit('deleted', userID, slotID, before.startDate)
    return archived
  }

  #emit(
    action: 'deleted' | 'restored' | 'updated',
    userID: string,
    slotID: string,
    date: Date,
  ): void {
    this.appEventBus.emit(`planning.${action}`, {
      userID,
      entityType: 'slot',
      entityID: slotID,
      date,
    })
  }
}

export { SlotDomain }
