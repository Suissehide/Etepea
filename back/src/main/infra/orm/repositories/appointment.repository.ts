import Boom from '@hapi/boom'

import type { IocContainer } from '../../../types/application/ioc'
import type {
  AnnouncedAbsenceRepo,
  AppointmentCreateEntityRepo,
  AppointmentEntityRepo,
  AppointmentRepositoryInterface,
  AppointmentUpdateEntityRepo,
  AppointmentWithPatientsRepo,
} from '../../../types/infra/orm/repositories/appointment.repository.interface'
import type {
  AppointmentPatientAddEntityRepo,
  AppointmentPatientEntityRepo,
} from '../../../types/infra/orm/repositories/appointmentPatient.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import { appointmentPatientsInclude } from '../includes/appointment-patient.include'
import {
  flattenSlot,
  soignantLinksInclude,
} from '../includes/slot-template.include'
import type { PostgresPrismaClient } from '../postgres-client'

// Relations sûres par construction : clés composites avec `serviceId`, et `patient` atteint par
// `(patientId, establishmentId)` posé par ce dépôt.
const appointmentInclude = {
  subThematic: true,
  appointmentPatients: appointmentPatientsInclude,
} as const
// Mêmes raisons ; voir slot-template.include.ts.
const appointmentWithSlotInclude = {
  ...appointmentInclude,
  slot: {
    include: {
      pathway: { include: { template: true } },
      ...soignantLinksInclude,
      location: true,
      thematic: true,
    },
  },
} as const
type WithSlot = { slot?: Parameters<typeof flattenSlot>[0] | null }
const flattenAppointment = <T extends WithSlot>(row: T) =>
  row.slot ? { ...row, slot: flattenSlot(row.slot) } : row

class AppointmentRepository implements AppointmentRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly errorHandler: ErrorHandlerInterface
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, errorHandler, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.errorHandler = errorHandler
    this.tenantContext = tenantContext
  }

  private get scope() {
    return this.tenantContext.scope()
  }

  findAll(): Promise<AppointmentEntityRepo[]> {
    return this.prisma.appointment.findMany({
      where: this.scope,
      include: appointmentInclude,
    })
  }

  // Convocations non envoyées des rendez-vous à venir, le plus proche d'abord.
  findConvocationsToSend(from: Date) {
    return this.prisma.appointmentPatient.findMany({
      where: {
        ...this.scope,
        convocationSent: false,
        appointment: { startDate: { gte: from } },
      },
      select: {
        id: true,
        patient: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            birthDate: true,
          },
        },
        appointment: {
          select: {
            id: true,
            startDate: true,
            type: true,
            subThematic: { select: { name: true } },
            slot: { select: { thematic: { select: { name: true } } } },
          },
        },
      },
      orderBy: [
        { appointment: { startDate: 'asc' } },
        { patient: { lastName: 'asc' } },
        { patient: { firstName: 'asc' } },
      ],
    })
  }

  // Absences annoncées par les patients : en cours, et traitées depuis peu (repliées à l'écran).
  findAnnouncedAbsences(from: Date) {
    return this.prisma.appointmentPatient.findMany({
      where: {
        ...this.scope,
        absenceAnnouncedAt: { not: null },
        appointment: { startDate: { gte: from } },
      },
      select: {
        id: true,
        absenceAnnouncedAt: true,
        absenceNote: true,
        absenceHandledAt: true,
        patient: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            birthDate: true,
          },
        },
        appointment: {
          select: {
            id: true,
            startDate: true,
            type: true,
            subThematic: { select: { name: true } },
            slot: { select: { thematic: { select: { name: true } } } },
          },
        },
      },
      orderBy: [{ appointment: { startDate: 'asc' } }, { id: 'asc' }],
    }) as Promise<AnnouncedAbsenceRepo[]>
  }

  async setAbsenceHandled(
    appointmentID: string,
    appointmentPatientID: string,
    handled: boolean,
  ): Promise<void> {
    const { count } = await this.prisma.appointmentPatient.updateMany({
      where: {
        ...this.scope,
        id: appointmentPatientID,
        appointmentId: appointmentID,
        absenceAnnouncedAt: { not: null },
      },
      data: { absenceHandledAt: handled ? new Date() : null },
    })
    if (count === 0) {
      throw Boom.notFound('Absence annoncée introuvable')
    }
  }

  async findByID(appointmentID: string) {
    try {
      const row = await this.prisma.appointment.findUniqueOrThrow({
        where: {
          id_serviceId: { id: appointmentID, serviceId: this.scope.serviceId },
        },
        include: appointmentWithSlotInclude,
      })
      return flattenAppointment(row)
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Appointment',
        error: err,
      })
    }
  }

  async create(
    appointmentCreateParams: AppointmentCreateEntityRepo,
  ): Promise<AppointmentEntityRepo> {
    try {
      const { patientIDs, transmissionNotes, convocationSent, ...rest } =
        appointmentCreateParams
      const { serviceId } = this.scope

      // Pas de création imbriquée : Prisma refuse `serviceId` dans l'enfant (déduit de la clé composite) et
      // le garde-fou l'exige. Création à plat, en transaction.
      return await this.prisma.$transaction(async (tx) => {
        const appointment = await tx.appointment.create({
          data: { ...rest, ...this.scope },
        })

        if (patientIDs && patientIDs.length > 0) {
          await tx.appointmentPatient.createMany({
            data: patientIDs.map((patientId) => ({
              appointmentId: appointment.id,
              patientId,
              ...this.scope,
              transmissionNotes: transmissionNotes ?? undefined,
              convocationSent,
            })),
          })
        }

        return tx.appointment.findUniqueOrThrow({
          where: { id_serviceId: { id: appointment.id, serviceId } },
          include: appointmentInclude,
        })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Appointment',
        error: err,
      })
    }
  }

  async update(
    appointmentID: string,
    appointmentUpdateParams: AppointmentUpdateEntityRepo,
  ): Promise<
    AppointmentWithPatientsRepo & { subThematic: { name: string } | null }
  > {
    const { appointmentPatients, ...appointmentData } = appointmentUpdateParams
    const { serviceId } = this.scope

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Suppression explicite : le client a fourni une liste de patients vide.
        if (appointmentPatients && appointmentPatients.length === 0) {
          return tx.appointment.delete({
            where: { id_serviceId: { id: appointmentID, serviceId } },
            include: appointmentInclude,
          })
        }

        // Met à jour le rendez-vous principal
        await tx.appointment.update({
          where: { id_serviceId: { id: appointmentID, serviceId } },
          data: appointmentData,
        })

        // Mise à jour partielle : la liste des patients n'est pas fournie,
        // on ne touche pas aux participants existants.
        if (!appointmentPatients) {
          return tx.appointment.findUniqueOrThrow({
            where: { id_serviceId: { id: appointmentID, serviceId } },
            include: appointmentInclude,
          })
        }

        // Supprime les patients qui ne sont plus présents
        const incomingIDs = appointmentPatients
          .map((ap) => ap.id)
          .filter((id): id is string => !!id)

        await tx.appointmentPatient.deleteMany({
          where: {
            appointmentId: appointmentID,
            serviceId,
            id: { notIn: incomingIDs.length ? incomingIDs : [''] },
          },
        })

        // Upsert chaque patient lié
        for (const ap of appointmentPatients) {
          await tx.appointmentPatient.upsert({
            where: {
              id_serviceId: { id: ap.id ?? '', serviceId },
            },
            update: {
              accompanying: ap.accompanying,
              status: ap.status,
              rejectionReason: ap.rejectionReason,
              transmissionNotes: ap.transmissionNotes,
              convocationSent: ap.convocationSent,
            },
            create: {
              ...this.scope,
              accompanying: ap.accompanying,
              status: ap.status,
              rejectionReason: ap.rejectionReason,
              transmissionNotes: ap.transmissionNotes,
              convocationSent: ap.convocationSent,
              appointmentId: appointmentID,
              patientId: ap.patientID,
            },
          })
        }

        // Retourne le rendez-vous complet avec patients
        return tx.appointment.findUniqueOrThrow({
          where: { id_serviceId: { id: appointmentID, serviceId } },
          include: appointmentInclude,
        })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Appointment',
        parentEntityName: 'AppointmentPatient',
        error: err,
      })
    }
  }

  async addPatientToAppointment(
    appointmentPatientUpdateParams: AppointmentPatientAddEntityRepo,
  ): Promise<AppointmentPatientEntityRepo> {
    try {
      const {
        appointmentID,
        patientID,
        accompanying,
        status,
        rejectionReason,
        transmissionNotes,
        convocationSent,
      } = appointmentPatientUpdateParams
      return await this.prisma.appointmentPatient.create({
        data: {
          ...this.scope,
          appointmentId: appointmentID,
          patientId: patientID,
          accompanying,
          status,
          rejectionReason,
          transmissionNotes,
          convocationSent,
        },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'AppointmentPatient',
        error: err,
      })
    }
  }

  async findLastEndDateForPatient(
    patientID: string,
    templateIDs: string[],
  ): Promise<Date | null> {
    const row = await this.prisma.appointment.findFirst({
      where: {
        ...this.scope,
        appointmentPatients: { some: { patientId: patientID } },
        slot: { pathway: { templateID: { in: templateIDs } } },
      },
      orderBy: { endDate: 'desc' },
      select: { endDate: true },
    })
    return row?.endDate ?? null
  }

  async findFirstStartDateForPatient(
    patientID: string,
    templateIDs: string[],
    from: Date,
  ): Promise<Date | null> {
    const row = await this.prisma.appointment.findFirst({
      where: {
        ...this.scope,
        startDate: { gte: from },
        appointmentPatients: { some: { patientId: patientID } },
        slot: { pathway: { templateID: { in: templateIDs } } },
      },
      orderBy: { startDate: 'asc' },
      select: { startDate: true },
    })
    return row?.startDate ?? null
  }

  async deleteOrphanedByIds(appointmentIDs: string[]): Promise<number> {
    if (appointmentIDs.length === 0) {
      return 0
    }
    const result = await this.prisma.appointment.deleteMany({
      where: {
        id: { in: appointmentIDs },
        serviceId: this.scope.serviceId,
        appointmentPatients: { none: {} },
      },
    })
    return result.count
  }

  async setConvocationSent(
    appointmentID: string,
    appointmentPatientID: string,
    convocationSent: boolean,
  ): Promise<void> {
    try {
      await this.prisma.appointmentPatient.update({
        where: {
          id_serviceId: {
            id: appointmentPatientID,
            serviceId: this.scope.serviceId,
          },
          appointmentId: appointmentID,
        },
        data: { convocationSent },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'AppointmentPatient',
        error: err,
      })
    }
  }

  async setPresenceStatus(
    appointmentID: string,
    appointmentPatientID: string,
    status: 'yes' | 'no' | null,
  ): Promise<void> {
    try {
      await this.prisma.appointmentPatient.update({
        where: {
          id_serviceId: {
            id: appointmentPatientID,
            serviceId: this.scope.serviceId,
          },
          appointmentId: appointmentID,
        },
        data: { status },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'AppointmentPatient',
        error: err,
      })
    }
  }

  async delete(appointmentID: string): Promise<AppointmentEntityRepo> {
    try {
      return await this.prisma.appointment.delete({
        where: {
          id_serviceId: { id: appointmentID, serviceId: this.scope.serviceId },
        },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Appointment',
        error: err,
      })
    }
  }
}

export { AppointmentRepository }
