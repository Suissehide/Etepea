import type { PathwayTemplate } from '../../../../generated/client'
import type { IocContainer } from '../../../types/application/ioc'
import type {
  PathwayTemplateCreateEntityRepo,
  PathwayTemplateRepositoryInterface,
  PathwayTemplateUpdateEntityRepo,
  PathwayTemplateWithSlotTemplatesRepo,
} from '../../../types/infra/orm/repositories/pathwayTemplate.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import {
  flattenSlotTemplate,
  soignantLinksInclude,
} from '../includes/slot-template.include'
import type { PostgresPrismaClient } from '../postgres-client'

// `location`/`thematic` : clés étrangères simples, sûres comme dans slot-template.include.ts.
// `slotTemplates` est une relation inverse sur `templateID` sans serviceId : sûre tant que le rattachement
// passe par `create`/`update` ci-dessous (clé composite). SlotTemplateRepository accepte encore un
// `templateID` brut sans vérification de service : validation des références à l'écriture encore à poser.
const withSlotTemplates = {
  slotTemplates: {
    include: { ...soignantLinksInclude, location: true, thematic: true },
  },
} as const

type Row = PathwayTemplate & {
  slotTemplates: Parameters<typeof flattenSlotTemplate>[0][]
}
const flatten = <T extends Row>({ slotTemplates, ...rest }: T) => ({
  ...rest,
  slotTemplates: slotTemplates.map(flattenSlotTemplate),
})

class PathwayTemplateRepository implements PathwayTemplateRepositoryInterface {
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

  async findAll(): Promise<PathwayTemplateWithSlotTemplatesRepo[]> {
    const rows = await this.prisma.pathwayTemplate.findMany({
      where: this.scope,
      include: withSlotTemplates,
      orderBy: { displayOrder: 'asc' },
    })
    return rows.map(flatten)
  }

  async reorder(orderedIds: string[]): Promise<void> {
    // Lignes verrouillées dans l'ordre des id : deux reorders concurrents attendent au lieu de se bloquer.
    const updates = orderedIds
      .map((id, index) => ({ id, index }))
      .sort((a, b) => a.id.localeCompare(b.id))
    await this.prisma.$transaction(
      updates.map(({ id, index }) =>
        this.prisma.pathwayTemplate.update({
          where: { id_serviceId: { id, serviceId: this.scope.serviceId } },
          data: { displayOrder: index },
        }),
      ),
    )
  }

  async findByID(
    pathwayTemplateID: string,
  ): Promise<PathwayTemplateWithSlotTemplatesRepo> {
    try {
      const row = await this.prisma.pathwayTemplate.findUniqueOrThrow({
        where: {
          id_serviceId: {
            id: pathwayTemplateID,
            serviceId: this.scope.serviceId,
          },
        },
        include: withSlotTemplates,
      })
      return flatten(row)
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'PathwayTemplate',
        error: err,
      })
    }
  }

  // Copie le parcours et ses créneaux modèles en une seule écriture, placée en fin de liste.
  async duplicate(
    pathwayTemplateID: string,
  ): Promise<PathwayTemplateWithSlotTemplatesRepo> {
    const source = await this.findByID(pathwayTemplateID)
    const displayOrder = await this.prisma.pathwayTemplate.count({
      where: this.scope,
    })
    try {
      const row = await this.prisma.pathwayTemplate.create({
        data: {
          ...this.scope,
          name: `${source.name} (copie)`,
          color: source.color,
          mainTag: source.mainTag,
          secondaryTags: source.secondaryTags,
          transmissionNotesRequired: source.transmissionNotesRequired,
          firstAppointmentOnly: source.firstAppointmentOnly,
          prerequisiteIDs: source.prerequisiteIDs,
          optional: source.optional,
          // Une copie est un nouveau parcours : elle naît en brouillon.
          draft: true,
          displayOrder,
          slotTemplates: {
            create: source.slotTemplates.map((st) => ({
              ...this.scope,
              startTime: st.startTime,
              endTime: st.endTime,
              offsetDays: st.offsetDays,
              isIndividual: st.isIndividual,
              capacity: st.capacity,
              thematicId: st.thematicId,
              locationID: st.locationID,
              description: st.description,
              color: st.color,
              soignantLinks: {
                create: st.soignants.map((s) => ({
                  soignantId: s.id,
                  establishmentId: this.scope.establishmentId,
                })),
              },
            })),
          },
        },
        include: withSlotTemplates,
      })
      return flatten(row)
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'PathwayTemplate',
        error: err,
      })
    }
  }

  async create(
    pathwayTemplateCreateParams: PathwayTemplateCreateEntityRepo,
  ): Promise<PathwayTemplateWithSlotTemplatesRepo> {
    const { slotTemplateIDs, newSlotTemplates, ...pathwayTemplateData } =
      pathwayTemplateCreateParams

    try {
      const row = await this.prisma.pathwayTemplate.create({
        data: {
          ...pathwayTemplateData,
          ...this.scope,
          // Le garde refuse un `connect` vide à côté d'un `create` : une seule clé à la fois.
          slotTemplates: newSlotTemplates
            ? {
                create: newSlotTemplates.map((st) => ({
                  ...st,
                  ...this.scope,
                })),
              }
            : {
                connect: slotTemplateIDs?.map((id) => ({
                  id_serviceId: { id, serviceId: this.scope.serviceId },
                })),
              },
        },
        include: withSlotTemplates,
      })
      return flatten(row)
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'PathwayTemplate',
        error: err,
      })
    }
  }

  async update(
    pathwayTemplateID: string,
    pathwayTemplateUpdateParams: PathwayTemplateUpdateEntityRepo,
  ): Promise<PathwayTemplateWithSlotTemplatesRepo> {
    try {
      const { slotTemplateIDs, ...data } = pathwayTemplateUpdateParams

      const row = await this.prisma.pathwayTemplate.update({
        where: {
          id_serviceId: {
            id: pathwayTemplateID,
            serviceId: this.scope.serviceId,
          },
        },
        data: {
          ...data,
          ...(slotTemplateIDs && {
            slotTemplates: {
              connect: slotTemplateIDs.map((id) => ({
                id_serviceId: { id, serviceId: this.scope.serviceId },
              })),
            },
          }),
        },
        include: withSlotTemplates,
      })
      return flatten(row)
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'PathwayTemplate',
        error: err,
      })
    }
  }

  async delete(
    pathwayTemplateID: string,
  ): Promise<PathwayTemplateWithSlotTemplatesRepo> {
    try {
      const row = await this.prisma.pathwayTemplate.delete({
        where: {
          id_serviceId: {
            id: pathwayTemplateID,
            serviceId: this.scope.serviceId,
          },
        },
        include: withSlotTemplates,
      })
      return flatten(row)
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'PathwayTemplate',
        error: err,
      })
    }
  }
}

export { PathwayTemplateRepository }
