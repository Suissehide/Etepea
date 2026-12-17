import Boom from '@hapi/boom'
import dayjs from 'dayjs'

import type { IocContainer } from '../types/application/ioc'
import type {
  AppointmentCreateEntityDomain,
  AppointmentDomainInterface,
  AppointmentEntityDomain,
  AppointmentUpdateEntityDomain,
} from '../types/domain/appointment.domain.interface'
import type { NotificationDispatcherInterface } from '../types/domain/notificationDispatcher.interface'
import type { SlotDomainInterface } from '../types/domain/slot.domain.interface'
import type {
  AppointmentRepositoryInterface,
  AppointmentWithPatientsRepo,
  AppointmentWithSessionRepo,
} from '../types/infra/orm/repositories/appointment.repository.interface'
import type { SubThematicRepositoryInterface } from '../types/infra/orm/repositories/subThematic.repository.interface'
import type { AppEventBus } from '../utils/app-event-bus'

class AppointmentDomain implements AppointmentDomainInterface {
  private readonly appointmentRepository: AppointmentRepositoryInterface
  private readonly slotDomain: SlotDomainInterface
  private readonly subThematicRepository: SubThematicRepositoryInterface
  private readonly appEventBus: AppEventBus
  private readonly notificationDispatcher: NotificationDispatcherInterface

  constructor({
    appointmentRepository,
    slotDomain,
    subThematicRepository,
    appEventBus,
    notificationDispatcher,
  }: IocContainer) {
    this.appointmentRepository = appointmentRepository
    this.slotDomain = slotDomain
    this.subThematicRepository = subThematicRepository
    this.appEventBus = appEventBus
    this.notificationDispatcher = notificationDispatcher
  }

  findAll(): Promise<AppointmentEntityDomain[]> {
    return this.appointmentRepository.findAll()
  }

  // Heures stockées en heure de Paris écrite en UTC : l'heure murale de Paris, maintenant.
  findConvocationsToSend() {
    const now = new Date()
      .toLocaleString('sv-SE', { timeZone: 'Europe/Paris' })
      .replace(' ', 'T')
    return this.appointmentRepository.findConvocationsToSend(
      new Date(`${now}Z`),
    )
  }

  // Une semaine en arrière : une absence traitée reste visible le temps qu'on la retrouve.
  findAnnouncedAbsences() {
    return this.appointmentRepository.findAnnouncedAbsences(
      dayjs().subtract(7, 'day').startOf('day').toDate(),
    )
  }

  async setAbsenceHandled(
    appointmentID: string,
    appointmentPatientID: string,
    handled: boolean,
    userID: string,
  ): Promise<void> {
    await this.appointmentRepository.setAbsenceHandled(
      appointmentID,
      appointmentPatientID,
      handled,
    )
    this.appEventBus.emit('appointment.updated', {
      userID,
      appointmentId: appointmentID,
      detail: handled
        ? 'absence annoncée traitée'
        : 'absence annoncée à traiter',
    })
  }

  findByID(appointmentID: string): Promise<AppointmentEntityDomain> {
    return this.appointmentRepository.findByID(appointmentID)
  }

  async create(
    appointmentCreateParams: AppointmentCreateEntityDomain,
    userID: string,
  ): Promise<AppointmentEntityDomain> {
    const slot = await this.slotDomain.findByID(appointmentCreateParams.slotID)
    if (slot.locked) {
      throw Boom.conflict(
        "Ce créneau est verrouillé : impossible d'y ajouter un rendez-vous.",
      )
    }
    if (slot.internal) {
      throw Boom.conflict(
        "Ce créneau est interne : impossible d'y ajouter un rendez-vous.",
      )
    }
    // Un créneau archivé est supprimé côté utilisateur : il ne garde que ses
    // rendez-vous existants, il n'en reçoit plus de nouveaux.
    if (slot.archivedAt) {
      throw Boom.conflict(
        "Ce créneau est supprimé : impossible d'y ajouter un rendez-vous.",
      )
    }
    await this.assertSubThematic(
      appointmentCreateParams.subThematicId,
      slot.thematicId,
    )
    const appointment = await this.appointmentRepository.create(
      appointmentCreateParams,
    )
    this.appEventBus.emit('appointment.created', {
      userID,
      appointmentId: appointment.id,
    })
    if (appointmentCreateParams.patientIDs.length > 0) {
      this.notificationDispatcher.patientsAdded(
        userID,
        appointment.id,
        appointmentCreateParams.patientIDs,
      )
      this.notificationDispatcher.slotFilled(userID, appointment.slotID)
    }
    return appointment
  }

  async update(
    appointmentID: string,
    appointmentUpdateParams: AppointmentUpdateEntityDomain,
    userID: string,
  ): Promise<AppointmentEntityDomain> {
    if (appointmentUpdateParams.slotID) {
      const slot = await this.slotDomain.findByID(
        appointmentUpdateParams.slotID,
      )
      if (slot.locked) {
        throw Boom.conflict(
          'Ce créneau est verrouillé : impossible de déplacer un rendez-vous dessus.',
        )
      }
      if (slot.internal) {
        throw Boom.conflict(
          'Ce créneau est interne : impossible de déplacer un rendez-vous dessus.',
        )
      }
      if (slot.archivedAt) {
        throw Boom.conflict(
          'Ce créneau est supprimé : impossible de déplacer un rendez-vous dessus.',
        )
      }
    }
    // Liste vide = suppression : instantané pris avant l'écriture, pas d'événement « updated ».
    const wasDeleted = appointmentUpdateParams.appointmentPatients?.length === 0
    const before = await this.appointmentRepository.findByID(appointmentID)
    const { subThematicId, slotID } = appointmentUpdateParams
    // Une sous-thématique déjà portée reste valable même supprimée ou détachée depuis.
    const changed =
      subThematicId !== before.subThematicId ||
      (slotID !== undefined && slotID !== before.slotID)
    if (typeof subThematicId === 'string' && changed) {
      const slot = await this.slotDomain.findByID(slotID ?? before.slotID)
      await this.assertSubThematic(subThematicId, slot.thematicId)
    }
    const snapshots = wasDeleted
      ? await this.notificationDispatcher.snapshot([appointmentID])
      : []
    const appointment = await this.appointmentRepository.update(
      appointmentID,
      appointmentUpdateParams,
    )
    if (wasDeleted) {
      this.notificationDispatcher.cancelled(userID, snapshots)
    } else {
      this.appEventBus.emit('appointment.updated', {
        userID,
        appointmentId: appointment.id,
      })
      this.#notifyChanges(userID, before, appointment, appointmentUpdateParams)
    }
    return appointment
  }

  // Compare avant/apres (patients ajoutes, absences, horaire) ; dediee pour la complexite de update().
  #notifyChanges(
    userID: string,
    before: AppointmentWithSessionRepo,
    after: AppointmentWithPatientsRepo,
    params: AppointmentUpdateEntityDomain,
  ): void {
    const known = new Set(before.appointmentPatients.map((p) => p.patientId))
    const added = after.appointmentPatients
      .filter((p) => !known.has(p.patientId))
      .map((p) => p.patientId)
    if (added.length > 0) {
      this.notificationDispatcher.patientsAdded(userID, after.id, added)
      this.notificationDispatcher.slotFilled(userID, after.slotID)
    }
    const wasNo = new Set(
      before.appointmentPatients
        .filter((p) => p.status === 'no')
        .map((p) => p.patientId),
    )
    const absent = after.appointmentPatients
      .filter(
        (p) =>
          p.status === 'no' && !p.rejectionReason && !wasNo.has(p.patientId),
      )
      .map((p) => p.patientId)
    if (absent.length > 0) {
      this.notificationDispatcher.absent(userID, after.id, absent)
    }
    if (
      before.startDate.getTime() !== after.startDate.getTime() ||
      (params.slotID && params.slotID !== before.slotID)
    ) {
      this.notificationDispatcher.moved(userID, after.id, {
        startDate: before.startDate,
        locationName: before.slot.location?.name ?? null,
      })
    }
  }

  async setConvocationSent(
    appointmentID: string,
    appointmentPatientID: string,
    convocationSent: boolean,
    userID: string,
  ): Promise<void> {
    await this.appointmentRepository.setConvocationSent(
      appointmentID,
      appointmentPatientID,
      convocationSent,
    )
    this.appEventBus.emit('appointment.updated', {
      userID,
      appointmentId: appointmentID,
      detail: convocationSent ? 'convocation envoyée' : 'convocation annulée',
    })
  }

  async setPresenceStatus(
    appointmentID: string,
    appointmentPatientID: string,
    status: 'yes' | 'no' | null,
    userID: string,
  ): Promise<void> {
    await this.appointmentRepository.setPresenceStatus(
      appointmentID,
      appointmentPatientID,
      status,
    )
    this.appEventBus.emit('appointment.updated', {
      userID,
      appointmentId: appointmentID,
      detail:
        status === 'yes'
          ? 'présent'
          : status === 'no'
            ? 'absent'
            : 'non pointé',
    })
  }

  async delete(
    appointmentID: string,
    userID: string,
  ): Promise<AppointmentEntityDomain> {
    const snapshots = await this.notificationDispatcher.snapshot([
      appointmentID,
    ])
    const deleted = await this.appointmentRepository.delete(appointmentID)
    this.notificationDispatcher.cancelled(userID, snapshots)
    return deleted
  }

  // Le repository répond 404 pour une sous-thématique d'un autre service.
  private async assertSubThematic(
    subThematicId: string | null | undefined,
    slotThematicId: string | null,
  ): Promise<void> {
    if (!subThematicId) {
      return
    }
    const sub = await this.subThematicRepository.findByID(subThematicId)
    if (!sub.thematics.some((t) => t.id === slotThematicId)) {
      throw Boom.badRequest(
        "Cette sous-thématique n'est pas rattachée à la thématique du créneau.",
      )
    }
  }
}

export { AppointmentDomain }
