import type { IocContainer } from '../../../types/application/ioc'
import type { PrimaTransactionClient } from '../../../types/infra/orm/client'
import type {
  SlotCreateEntityRepo,
  SlotDateRangeRepo,
  SlotDTORepo,
  SlotEntityRepo,
  SlotRepositoryInterface,
  SlotUpdateEntityRepo,
} from '../../../types/infra/orm/repositories/slot.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import { appointmentPatientsInclude } from '../includes/appointment-patient.include'
import {
  flattenSlot,
  slotSettingsInclude,
} from '../includes/slot-template.include'
import type { PostgresPrismaClient } from '../postgres-client'

// Include partagé : un créneau embarque ses réglages (liens soignants aplatis
// par flattenSlot), son parcours et ses rendez-vous.
const slotInclude = {
  ...slotSettingsInclude,
  pathway: { include: { template: true } },
  appointments: {
    include: {
      subThematic: true,
      appointmentPatients: appointmentPatientsInclude,
    },
  },
} as const

// `pathwayID` n'est plus accepté en entrée (voir SlotCreateEntityRepo) : le
// seul rattachement légitime d'un créneau à un parcours est le `connect`
// composite interne à PathwayRepository. On le retire aussi à l'exécution,
// avant le passage à Prisma : les paramètres viennent d'un corps de requête,
// et l'invariant ne doit pas reposer sur le seul typage ni sur l'effet de
// bord d'un schéma Zod qui, aujourd'hui, ne déclare pas la clé.
const withoutPathwayID = <T extends object>(params: T): T => {
  const { pathwayID: _pathwayID, ...rest } = params as T & {
    pathwayID?: string
  }
  return rest as T
}

class SlotRepository implements SlotRepositoryInterface {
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

  async findAll(dateRange?: SlotDateRangeRepo): Promise<SlotDTORepo[]> {
    const rows = await this.prisma.slot.findMany({
      // Un créneau est retenu dès qu'il chevauche la fenêtre : il doit finir
      // après le début demandé et commencer avant la fin demandée.
      where: {
        ...this.scope,
        ...(dateRange?.from ? { endDate: { gt: dateRange.from } } : {}),
        ...(dateRange?.to ? { startDate: { lt: dateRange.to } } : {}),
        ...(dateRange?.patientID
          ? {
              appointments: {
                some: {
                  appointmentPatients: {
                    some: { patientId: dateRange.patientID },
                  },
                },
              },
            }
          : {}),
        ...(dateRange?.pathwaysOfPatientID
          ? {
              pathway: {
                slots: {
                  some: {
                    appointments: {
                      some: {
                        appointmentPatients: {
                          some: { patientId: dateRange.pathwaysOfPatientID },
                        },
                      },
                    },
                  },
                },
              },
            }
          : {}),
      },
      include: slotInclude,
    })
    return rows.map(flattenSlot)
  }

  async findByID(slotID: string): Promise<SlotDTORepo> {
    try {
      const row = await this.prisma.slot.findUniqueOrThrow({
        where: {
          id_serviceId: { id: slotID, serviceId: this.scope.serviceId },
        },
        include: slotInclude,
      })
      return flattenSlot(row)
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Slot',
        error: err,
      })
    }
  }

  async create(
    slotCreateParams: SlotCreateEntityRepo,
    copiedFromSlotID?: string,
  ): Promise<SlotDTORepo> {
    try {
      // Parcours et étape d'une copie viennent de l'original, relu dans le service courant.
      const original = copiedFromSlotID
        ? await this.prisma.slot.findUniqueOrThrow({
            where: {
              id_serviceId: {
                id: copiedFromSlotID,
                serviceId: this.scope.serviceId,
              },
            },
            select: { pathwayID: true, stepID: true },
          })
        : null
      const { soignantIDs, ...rest } = withoutPathwayID(slotCreateParams)
      const row = await this.prisma.slot.create({
        data: {
          ...rest,
          ...(original && {
            pathwayID: original.pathwayID,
            stepID: original.stepID,
          }),
          ...this.scope,
          ...(soignantIDs !== undefined && {
            soignantLinks: { create: this.#links(soignantIDs) },
          }),
        },
        include: slotInclude,
      })
      return flattenSlot(row)
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Slot',
        parentEntityName: 'Soignant',
        error: err,
      })
    }
  }

  #links(soignantIDs: string[]) {
    return soignantIDs.map((soignantId) => ({
      soignantId,
      establishmentId: this.scope.establishmentId,
    }))
  }

  async update(
    slotID: string,
    slotUpdateParams: SlotUpdateEntityRepo,
  ): Promise<SlotDTORepo> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const { soignantIDs, ...slotData } = withoutPathwayID(slotUpdateParams)

        const where = {
          id_serviceId: { id: slotID, serviceId: this.scope.serviceId },
        }
        const newStart = slotData.startDate
        if (typeof newStart === 'string' || newStart instanceof Date) {
          const before = await tx.slot.findUniqueOrThrow({
            where,
            select: { startDate: true },
          })
          await this.#shiftAppointments(
            tx,
            slotID,
            new Date(newStart).getTime() - before.startDate.getTime(),
          )
        }

        const row = await tx.slot.update({
          where,
          data: {
            ...slotData,
            ...(soignantIDs !== undefined && {
              soignantLinks: {
                deleteMany: {},
                create: this.#links(soignantIDs),
              },
            }),
          },
          include: slotInclude,
        })
        return flattenSlot(row)
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Slot',
        parentEntityName: 'Soignant',
        error: err,
      })
    }
  }

  // Les rendez-vous suivent le créneau quand il change de date ou d'heure.
  async #shiftAppointments(
    tx: PrimaTransactionClient,
    slotID: string,
    deltaMs: number,
  ): Promise<void> {
    if (deltaMs === 0) {
      return
    }
    const { serviceId } = this.scope
    const appointments = await tx.appointment.findMany({
      where: { slotID, serviceId },
      select: { id: true, startDate: true, endDate: true },
    })
    for (const a of appointments) {
      await tx.appointment.update({
        where: { id_serviceId: { id: a.id, serviceId } },
        data: {
          startDate: new Date(a.startDate.getTime() + deltaMs),
          endDate: new Date(a.endDate.getTime() + deltaMs),
        },
      })
    }
  }

  async delete(slotID: string): Promise<SlotEntityRepo> {
    try {
      return await this.prisma.slot.delete({
        where: {
          id_serviceId: { id: slotID, serviceId: this.scope.serviceId },
        },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Slot',
        error: err,
      })
    }
  }
}

export { SlotRepository }
