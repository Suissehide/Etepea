import Boom from '@hapi/boom'
import dayjs from 'dayjs'

import type { Slot, SlotTemplate, Soignant } from '../../../../generated/client'
import type { IocContainer } from '../../../types/application/ioc'
import type { PrimaTransactionClient } from '../../../types/infra/orm/client'
import type { AppointmentWithPatientsRepo } from '../../../types/infra/orm/repositories/appointment.repository.interface'
import type {
  PathwayCreateEntityRepo,
  PathwayEntityRepo,
  PathwayRepositoryInterface,
  PathwayRestoreData,
  PathwayUpdateEntityRepo,
  PathwayWithSlotsRepo,
  PathwayWithTemplateAndSlotsRepo,
  RefreshAppearanceResultRepo,
  RegeneratePathwaysResultRepo,
  TrackingPathwayRepo,
} from '../../../types/infra/orm/repositories/pathway.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import { combineDateAndTime } from '../../../utils/date'
import {
  buildWeekMapping,
  computeEffectiveOffset,
  linkSlotsToEtapes,
} from '../../../utils/pathway-schedule'
import {
  flattenSlot,
  soignantLinksInclude,
} from '../includes/slot-template.include'
import type { PostgresPrismaClient } from '../postgres-client'

// Ce que `soignantLinksInclude` ramene avec un creneau modele.
type SlotTemplateAvecSoignants = SlotTemplate & {
  soignantLinks: { soignantId: string }[]
}

type Apparence = Pick<SlotTemplate, 'color' | 'description' | 'thematicId'>

// La thématique d'un créneau qui porte des rendez-vous reste : ses rendez-vous en dépendent.
const appearanceChanges = (
  actuel: Apparence,
  etape: Apparence,
  aDesRendezVous: boolean,
): Partial<Apparence> | null => {
  const changes: Partial<Apparence> = {}
  if (actuel.color !== etape.color) {
    changes.color = etape.color
  }
  if ((actuel.description ?? '') !== (etape.description ?? '')) {
    changes.description = etape.description
  }
  if (!aDesRendezVous && actuel.thematicId !== etape.thematicId) {
    changes.thematicId = etape.thematicId
  }
  return Object.keys(changes).length > 0 ? changes : null
}

// Include partagé : un parcours embarque ses créneaux, chacun avec son
// modèle de créneau (liens soignants aplatis par flattenSlot) et ses
// rendez-vous. `slotTemplate` est atteint par la clé composite
// (slotTemplateID, serviceId) : sûre par construction, la colonne de tenant
// est déjà dans la clé étrangère. `appointments` (clé composite (slotID,
// serviceId)), `appointmentPatients` (clé composite (appointmentId,
// serviceId)) et `patient` (clé composite (patientId, establishmentId))
// sont sûres pour la même raison.
//
// `slots` elle-même est la relation inverse Pathway → Slot, portée par le
// FK scalaire `pathwayID` (pas de clé composite avec serviceId) : voir la
// note dans pathwayTemplate.repository.ts sur `slotTemplates`, le même
// raisonnement s'applique ici à l'identique. Elle est sûre parce que
// `pathwayID` n'est jamais écrit depuis l'extérieur : les types d'entrée de
// SlotRepository/SlotDomain l'excluent, et la seule écriture de cette
// colonne est le `connect` composite de `create` ci-dessous, complété par la
// construction interne de `regenerate`/`delete`. Aucun identifiant de
// parcours venu d'un client ne peut donc atteindre cette colonne.
const slotsWithTemplateInclude = {
  slots: {
    include: {
      slotTemplate: { include: soignantLinksInclude },
      appointments: {
        include: { appointmentPatients: { include: { patient: true } } },
      },
    },
  },
} as const
// Ligne de créneau telle que la ramène `slotsWithTemplateInclude`. La
// nommer ici plutôt que de la déduire de la contrainte de `flattenSlot`
// (qui, elle, ignore `appointments`) préserve les rendez-vous dans le
// résultat aplati.
type SlotRowWithAppointments = Slot & {
  slotTemplate: SlotTemplate & { soignantLinks: { soignant: Soignant }[] }
  appointments: AppointmentWithPatientsRepo[]
}
const flattenSlots = <T extends { slots: SlotRowWithAppointments[] }>({
  slots,
  ...rest
}: T) => ({
  ...rest,
  slots: slots.map((slot) => flattenSlot(slot)),
})

class PathwayRepository implements PathwayRepositoryInterface {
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

  findAll(): Promise<PathwayWithTemplateAndSlotsRepo[]> {
    return this.prisma.pathway.findMany({
      where: this.scope,
      include: {
        // `template` : scalaire `templateID`, relation à un seul
        // enregistrement — même sûreté que `template`/`location`/`thematic`
        // dans slot-template.include.ts. `slots` : voir la note en tête de
        // fichier.
        template: true,
        slots: true,
      },
    })
  }

  async findByID(pathwayID: string): Promise<PathwayEntityRepo> {
    try {
      return await this.prisma.pathway.findUniqueOrThrow({
        where: {
          id_serviceId: { id: pathwayID, serviceId: this.scope.serviceId },
        },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Pathway',
        error: err,
      })
    }
  }

  async findByTemplateIDAndDate(
    pathwayTemplateID: string,
    startDate: Date,
  ): Promise<PathwayWithSlotsRepo[]> {
    const startOfDay = new Date(startDate)
    startOfDay.setHours(0, 0, 0, 0)
    try {
      const rows = await this.prisma.pathway.findMany({
        where: {
          ...this.scope,
          startDate: { gte: startOfDay },
          template: {
            id: pathwayTemplateID,
          },
        },
        orderBy: {
          startDate: 'asc',
        },
        include: slotsWithTemplateInclude,
      })
      return rows.map(flattenSlots)
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Pathway',
        error: err,
      })
    }
  }

  // Extraites de `regeneratePathways` : son rappel de transaction empilait trois boucles et
  // depassait la complexite cognitive du linter. Decoupage SANS changement de comportement.

  // Retire les creneaux vides d'un parcours, et les modeles CLONES qu'ils portaient.
  async #supprimerCreneauxVides(
    tx: PrimaTransactionClient,
    emptySlots: Slot[],
  ): Promise<number> {
    if (emptySlots.length === 0) {
      return 0
    }
    await tx.slot.deleteMany({
      where: {
        id: { in: emptySlots.map((slot) => slot.id) },
        serviceId: this.scope.serviceId,
      },
    })
    // Guard: only cloned slot templates (templateID null) are ever
    // deleted — never a master template shared by a PathwayTemplate.
    await tx.slotTemplate.deleteMany({
      where: {
        id: { in: emptySlots.map((slot) => slot.slotTemplateID) },
        templateID: null,
        serviceId: this.scope.serviceId,
      },
    })
    return emptySlots.length
  }

  // Recree les creneaux d'un parcours depuis les creneaux modeles, en sautant ceux qu'un
  // creneau conserve couvre deja et ceux qui tomberaient avant la date choisie.
  async #recreerCreneaux(
    tx: PrimaTransactionClient,
    params: {
      slotTemplates: SlotTemplateAvecSoignants[]
      pathwayID: string
      pathwayStartDate: Date
      occupiedSlots: Slot[]
      weekMapping: ReturnType<typeof buildWeekMapping>
      startOfDay: Date
    },
  ): Promise<number> {
    let crees = 0
    for (const slotTemplate of params.slotTemplates) {
      const effectiveOffset = computeEffectiveOffset(
        slotTemplate.offsetDays ?? 0,
        params.weekMapping,
      )
      const base = dayjs(params.pathwayStartDate)
        .add(effectiveOffset, 'day')
        .toISOString()
      const start = combineDateAndTime(base, slotTemplate.startTime)
      const end = combineDateAndTime(base, slotTemplate.endTime)

      // Skip regenerating a step already covered by a kept slot.
      const alreadyCovered = params.occupiedSlots.some(
        (slot) => slot.startDate.getTime() === start.getTime(),
      )
      if (alreadyCovered || start < params.startOfDay) {
        continue
      }

      const clonedSlotTemplate = await tx.slotTemplate.create({
        data: {
          ...this.scope,
          startTime: slotTemplate.startTime,
          endTime: slotTemplate.endTime,
          offsetDays: effectiveOffset,
          isIndividual: slotTemplate.isIndividual,
          capacity: slotTemplate.capacity,
          thematicId: slotTemplate.thematicId,
          locationID: slotTemplate.locationID,
          description: slotTemplate.description,
          color: slotTemplate.color,
          sourceSlotTemplateID: slotTemplate.id,
          soignantLinks: {
            create: slotTemplate.soignantLinks.map((l) => ({
              soignantId: l.soignantId,
              establishmentId: this.scope.establishmentId,
            })),
          },
        },
      })

      await tx.slot.create({
        data: {
          ...this.scope,
          startDate: start,
          endDate: end,
          slotTemplateID: clonedSlotTemplate.id,
          pathwayID: params.pathwayID,
        },
      })
      crees += 1
    }
    return crees
  }

  async regenerate(
    pathwayTemplateIDs: string[],
    fromDate: Date,
  ): Promise<RegeneratePathwaysResultRepo> {
    const templates = await this.prisma.pathwayTemplate.findMany({
      where: {
        id: { in: pathwayTemplateIDs },
        serviceId: this.scope.serviceId,
      },
      include: { slotTemplates: { include: soignantLinksInclude } },
    })
    if (templates.length !== new Set(pathwayTemplateIDs).size) {
      throw Boom.notFound('PathwayTemplate not found')
    }

    const startOfDay = new Date(fromDate)
    startOfDay.setHours(0, 0, 0, 0)

    try {
      return await this.prisma.$transaction(async (tx) => {
        const forbiddenWeeks = await tx.forbiddenWeek.findMany({
          where: this.scope,
        })

        let pathwaysUpdated = 0
        let slotsDeleted = 0
        let slotsKept = 0
        let slotsCreated = 0

        for (const template of templates) {
          const maxOffsetDays =
            template.slotTemplates.length > 0
              ? Math.max(
                  ...template.slotTemplates.map((st) => st.offsetDays ?? 0),
                )
              : 0

          const pathways = await tx.pathway.findMany({
            where: {
              ...this.scope,
              templateID: template.id,
              // Parcours en cours à la date choisie : démarré avant mais avec des créneaux après.
              OR: [
                { startDate: { gte: startOfDay } },
                { slots: { some: { startDate: { gte: startOfDay } } } },
              ],
            },
            include: {
              slots: {
                include: { appointments: { select: { id: true } } },
              },
            },
          })
          pathwaysUpdated += pathways.length

          for (const pathway of pathways) {
            // Avant la date choisie, rien ne bouge : ces créneaux sont conservés comme occupés.
            const occupiedSlots = pathway.slots.filter(
              (slot) =>
                slot.appointments.length > 0 || slot.startDate < startOfDay,
            )
            const emptySlots = pathway.slots.filter(
              (slot) => !occupiedSlots.includes(slot),
            )

            slotsDeleted += await this.#supprimerCreneauxVides(tx, emptySlots)

            slotsKept += occupiedSlots.length

            const weekMapping = buildWeekMapping(
              pathway.startDate,
              maxOffsetDays,
              forbiddenWeeks,
            )

            slotsCreated += await this.#recreerCreneaux(tx, {
              slotTemplates: template.slotTemplates,
              pathwayID: pathway.id,
              pathwayStartDate: pathway.startDate,
              occupiedSlots,
              weekMapping,
              startOfDay,
            })
          }
        }

        return {
          pathwaysUpdated,
          slotsDeleted,
          slotsKept,
          slotsCreated,
        }
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Pathway',
        error: err,
      })
    }
  }

  async #appliquerApparence(
    tx: PrimaTransactionClient,
    slot: Slot & { slotTemplate: SlotTemplate; appointments: unknown[] },
    etape: Apparence | undefined,
  ): Promise<'introuvable' | 'modifie' | 'inchange'> {
    if (!etape) {
      return 'introuvable'
    }
    const changes = appearanceChanges(
      slot.slotTemplate,
      etape,
      slot.appointments.length > 0,
    )
    if (!changes) {
      return 'inchange'
    }
    // templateID null : seul le clone du créneau change, jamais le théorique.
    await tx.slotTemplate.updateMany({
      where: {
        id: slot.slotTemplateID,
        templateID: null,
        serviceId: this.scope.serviceId,
      },
      data: changes,
    })
    return 'modifie'
  }

  // Reporte couleur, description et thématique du théorique sans rien supprimer ni déplacer.
  async refreshAppearance(
    pathwayTemplateIDs: string[],
    fromDate: Date,
  ): Promise<RefreshAppearanceResultRepo> {
    const templates = await this.prisma.pathwayTemplate.findMany({
      where: {
        id: { in: pathwayTemplateIDs },
        serviceId: this.scope.serviceId,
      },
      include: { slotTemplates: true },
    })
    if (templates.length !== new Set(pathwayTemplateIDs).size) {
      throw Boom.notFound('PathwayTemplate not found')
    }

    const startOfDay = new Date(fromDate)
    startOfDay.setHours(0, 0, 0, 0)

    try {
      return await this.prisma.$transaction(async (tx) => {
        const forbiddenWeeks = await tx.forbiddenWeek.findMany({
          where: this.scope,
        })
        let pathwaysUpdated = 0
        const issues: string[] = []

        for (const template of templates) {
          const maxOffsetDays = Math.max(
            0,
            ...template.slotTemplates.map((st) => st.offsetDays),
          )
          const pathways = await tx.pathway.findMany({
            where: {
              ...this.scope,
              templateID: template.id,
              slots: { some: { startDate: { gte: startOfDay } } },
            },
            include: {
              slots: {
                where: { archivedAt: null, startDate: { gte: startOfDay } },
                include: {
                  slotTemplate: true,
                  appointments: { select: { id: true } },
                },
              },
            },
          })
          pathwaysUpdated += pathways.length

          for (const pathway of pathways) {
            const weekMapping = buildWeekMapping(
              pathway.startDate,
              maxOffsetDays,
              forbiddenWeeks,
            )
            const liens = linkSlotsToEtapes(
              pathway.slots.map((slot) => slot.slotTemplate),
              template.slotTemplates,
              weekMapping,
            )
            for (const slot of pathway.slots) {
              const etape = liens.get(slot.slotTemplate)
              issues.push(await this.#appliquerApparence(tx, slot, etape))
            }
          }
        }
        return {
          pathwaysUpdated,
          slotsUpdated: issues.filter((i) => i === 'modifie').length,
          slotsUnmatched: issues.filter((i) => i === 'introuvable').length,
        }
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Pathway',
        error: err,
      })
    }
  }

  async findByTemplateTagWithFutureSlots(
    tag: string,
    date: Date,
  ): Promise<PathwayWithSlotsRepo[]> {
    const startOfDay = new Date(date)
    startOfDay.setHours(0, 0, 0, 0)
    try {
      const rows = await this.prisma.pathway.findMany({
        where: {
          ...this.scope,
          template: {
            mainTag: tag,
          },
          slots: {
            some: {
              startDate: { gte: startOfDay },
            },
          },
        },
        orderBy: {
          startDate: 'asc',
        },
        include: slotsWithTemplateInclude,
      })
      return rows.map(flattenSlots)
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Pathway',
        error: err,
      })
    }
  }

  async findTracking(
    year: number,
    month: number,
  ): Promise<TrackingPathwayRepo[]> {
    const startOfMonth = new Date(Date.UTC(year, month - 1, 1))
    const endOfMonth = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999))

    const pathways = await this.prisma.pathway.findMany({
      where: {
        ...this.scope,
        slots: {
          some: {
            startDate: {
              gte: startOfMonth,
              lte: endOfMonth,
            },
          },
        },
      },
      include: {
        // `template` : même sûreté que dans findAll ci-dessus (scalaire,
        // un seul enregistrement). `slots` : voir la note en tête de
        // fichier — le `where` ci-dessous ne filtre que par date, pas par
        // tenant.
        template: true,
        slots: {
          where: {
            startDate: {
              gte: startOfMonth,
              lte: endOfMonth,
            },
          },
          include: {
            appointments: {
              include: {
                appointmentPatients: {
                  include: {
                    patient: true,
                  },
                },
              },
            },
          },
        },
      },
    })

    const pathwayIds = pathways.map((p) => p.id)
    const endDates = await this.prisma.slot.groupBy({
      by: ['pathwayID'],
      where: { pathwayID: { in: pathwayIds }, serviceId: this.scope.serviceId },
      _max: { endDate: true },
    })
    const endDateMap = new Map(
      endDates.map((e) => [e.pathwayID, e._max.endDate]),
    )

    return pathways.map((pathway) => {
      const patientMap = new Map<
        string,
        TrackingPathwayRepo['patients'][number]
      >()

      const appointmentEntries = pathway.slots.flatMap((slot) =>
        slot.appointments.flatMap((appointment) =>
          appointment.appointmentPatients.map((ap) => ({ appointment, ap })),
        ),
      )

      for (const { appointment, ap } of appointmentEntries) {
        const patientId = ap.patient.id
        let patientEntry = patientMap.get(patientId)
        if (!patientEntry) {
          patientEntry = {
            id: ap.patient.id,
            firstName: ap.patient.firstName,
            lastName: ap.patient.lastName,
            appointments: [],
          }
          patientMap.set(patientId, patientEntry)
        }
        patientEntry.appointments.push({
          appointmentId: appointment.id,
          appointmentPatientId: ap.id,
          date: appointment.startDate,
          status: ap.status,
        })
      }

      return {
        id: pathway.id,
        startDate: pathway.startDate,
        endDate: endDateMap.get(pathway.id) ?? null,
        template: pathway.template
          ? {
              id: pathway.template.id,
              name: pathway.template.name,
              color: pathway.template.color,
              mainTag: pathway.template.mainTag,
              secondaryTags: pathway.template.secondaryTags,
            }
          : null,
        patients: Array.from(patientMap.values()),
      }
    })
  }

  async create(
    pathwayCreateParams: PathwayCreateEntityRepo,
  ): Promise<PathwayEntityRepo> {
    try {
      return await this.prisma.pathway.create({
        data: {
          ...this.scope,
          startDate: pathwayCreateParams.startDate,
          templateID: pathwayCreateParams.templateID ?? null,
          slots: {
            connect: pathwayCreateParams.slotIDs.map((id) => ({
              id_serviceId: { id, serviceId: this.scope.serviceId },
            })),
          },
        },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Pathway',
        error: err,
      })
    }
  }

  async update(
    pathwayID: string,
    pathwayUpdateParams: PathwayUpdateEntityRepo,
  ): Promise<PathwayEntityRepo> {
    try {
      return await this.prisma.pathway.update({
        where: {
          id_serviceId: { id: pathwayID, serviceId: this.scope.serviceId },
        },
        data: pathwayUpdateParams,
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Pathway',
        error: err,
      })
    }
  }

  async findLiveAppointmentIDs(pathwayID: string): Promise<string[]> {
    try {
      const slots = await this.prisma.slot.findMany({
        where: { pathwayID, archivedAt: null, serviceId: this.scope.serviceId },
        select: { appointments: { select: { id: true } } },
      })
      return slots.flatMap((slot) => slot.appointments.map((a) => a.id))
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Pathway',
        error: err,
      })
    }
  }

  // Les créneaux sont archivés puis détachés (SET NULL) ; les modèles clonés restent pour la restauration.
  async archive(pathwayID: string): Promise<PathwayRestoreData> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const { serviceId } = this.scope
        const pathway = await tx.pathway.findUniqueOrThrow({
          where: { id_serviceId: { id: pathwayID, serviceId } },
          include: {
            slots: { where: { archivedAt: null }, select: { id: true } },
            patientPriorities: {
              select: { patientID: true, priority: true },
            },
          },
        })
        const slotIds = pathway.slots.map((slot) => slot.id)
        await tx.slot.updateMany({
          where: { id: { in: slotIds }, serviceId },
          data: { archivedAt: new Date() },
        })
        await tx.pathway.delete({
          where: { id_serviceId: { id: pathwayID, serviceId } },
        })
        return {
          pathway: {
            id: pathway.id,
            startDate: pathway.startDate.toISOString().slice(0, 10),
            templateID: pathway.templateID,
          },
          slotIds,
          priorities: pathway.patientPriorities,
        }
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Pathway',
        error: err,
      })
    }
  }

  // Modèle disparu : templateID repasse à null ; créneaux ou patients disparus : ignorés.
  async restore({ pathway, slotIds, priorities }: PathwayRestoreData) {
    try {
      await this.prisma.$transaction(async (tx) => {
        const { serviceId, establishmentId } = this.scope
        const template = pathway.templateID
          ? await tx.pathwayTemplate.findFirst({
              where: { id: pathway.templateID, serviceId },
              select: { id: true },
            })
          : null
        await tx.pathway.create({
          data: {
            id: pathway.id,
            startDate: new Date(pathway.startDate),
            templateID: template?.id ?? null,
            serviceId,
            establishmentId,
          },
        })
        await tx.slot.updateMany({
          where: { id: { in: slotIds }, serviceId },
          data: { pathwayID: pathway.id, archivedAt: null },
        })
        const patients = await tx.patient.findMany({
          where: {
            id: { in: priorities.map((p) => p.patientID) },
            establishmentId,
          },
          select: { id: true },
        })
        const alive = new Set(patients.map((p) => p.id))
        await tx.patientPathwayPriority.createMany({
          data: priorities
            .filter((p) => alive.has(p.patientID))
            .map((p) => ({
              ...p,
              pathwayID: pathway.id,
              serviceId,
              establishmentId,
            })),
          skipDuplicates: true,
        })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Pathway',
        error: err,
      })
    }
  }
}

export { PathwayRepository }
