import type { IocContainer } from '../../../types/application/ioc'
import type { PrimaTransactionClient } from '../../../types/infra/orm/client'
import type {
  ServiceCreateEntityRepo,
  ServiceEntityRepo,
  ServiceRepositoryInterface,
  ServiceUpdateEntityRepo,
} from '../../../types/infra/orm/repositories/service.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import { defaultRolesInput } from '../../../utils/default-roles'
import type { PostgresPrismaClient } from '../postgres-client'

// Famille établissement : utilisable depuis l'administration (sans service courant), sauf
// `#createDefaultRoles` (mode système déclaré).
class ServiceRepository implements ServiceRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly errorHandler: ErrorHandlerInterface
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, errorHandler, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.errorHandler = errorHandler
    this.tenantContext = tenantContext
  }

  private get establishmentScope() {
    return this.tenantContext.establishmentScope()
  }

  findAll(): Promise<ServiceEntityRepo[]> {
    return this.prisma.service.findMany({
      where: this.establishmentScope,
      orderBy: { createdAt: 'asc' },
    })
  }

  async findByID(serviceID: string): Promise<ServiceEntityRepo> {
    try {
      return await this.prisma.service.findUniqueOrThrow({
        where: {
          id_establishmentId: { id: serviceID, ...this.establishmentScope },
        },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Service',
        error: err,
      })
    }
  }

  // Le créateur devient coordinateur, dans la même transaction que la création. Sous octroi il n'a pas
  // de rattachement réel (l'octroi n'est jamais matérialisé) : `findFirst` le tolère et le service naît
  // sans membre. Le filtre `establishmentId` évite de prendre son appartenance à un autre
  // établissement.
  async create(
    { name }: ServiceCreateEntityRepo,
    creatorUserId: string,
  ): Promise<ServiceEntityRepo> {
    const { establishmentId } = this.establishmentScope
    try {
      return await this.prisma.$transaction(async (tx) => {
        const service = await tx.service.create({
          data: { name, establishmentId },
        })
        const coordinateurId = await this.#createDefaultRoles(
          tx,
          service.id,
          establishmentId,
        )
        const membership = await tx.establishmentMembership.findFirst({
          where: { userId: creatorUserId, establishmentId },
        })
        if (membership) {
          await tx.serviceMembership.create({
            data: {
              establishmentMembershipId: membership.id,
              serviceId: service.id,
              establishmentId,
              roleId: coordinateurId,
            },
          })
        }
        return service
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Service',
        error: err,
      })
    }
  }

  // Mode système déclaré (runAsSystem-unicite.test.ts), borné au service créé ; rend l'id du Coordinateur.
  async #createDefaultRoles(
    tx: PrimaTransactionClient,
    serviceId: string,
    establishmentId: string,
  ): Promise<string> {
    const roles = await this.tenantContext.runAsSystem(
      async () =>
        await tx.serviceRoleDef.createManyAndReturn({
          data: defaultRolesInput().map((role) => ({
            ...role,
            serviceId,
            establishmentId,
          })),
          select: { id: true, preset: true },
        }),
    )
    const coordinateur = roles.find((r) => r.preset === 'COORDINATEUR')
    if (!coordinateur) {
      throw new Error('Rôle Coordinateur absent des rôles par défaut')
    }
    return coordinateur.id
  }

  async update(
    serviceID: string,
    serviceUpdateParams: ServiceUpdateEntityRepo,
  ): Promise<ServiceEntityRepo> {
    try {
      return await this.prisma.service.update({
        where: {
          id_establishmentId: { id: serviceID, ...this.establishmentScope },
        },
        data: serviceUpdateParams,
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Service',
        error: err,
      })
    }
  }
}

export { ServiceRepository }
