import type { IocContainer } from '../../../types/application/ioc'
import type { PrimaTransactionClient } from '../../../types/infra/orm/client'
import type {
  MembershipCreateRepo,
  MembershipRepositoryInterface,
  MembershipRow,
  MembershipUpdateRepo,
  ServiceMemberRow,
} from '../../../types/infra/orm/repositories/membership.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import type { PostgresPrismaClient } from '../postgres-client'

// Famille établissement. `user` est une relation à-un depuis une ligne filtrée, sans `password` ni
// `salt` ; `serviceMemberships` reçoit un filtre explicite sur `establishmentId`.
class MembershipRepository implements MembershipRepositoryInterface {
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

  // Membres du service courant ; `scope()` porte établissement et service.
  private readonly serviceMemberSelect = {
    id: true,
    establishmentMembershipId: true,
    roleId: true,
    soignantIds: true,
    establishmentMembership: {
      select: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            deactivatedAt: true,
            lastLoginAt: true,
          },
        },
      },
    },
  } as const

  // Nom du rôle lu à part : le garde refuse l'include à-un `roleDef` (aucun `where` possible).
  async #withRoles<T extends { roleId: string }>(
    rows: T[],
  ): Promise<(Omit<T, 'roleId'> & { role: { id: string; name: string } })[]> {
    const roleIds = [...new Set(rows.map((r) => r.roleId))]
    const roles =
      roleIds.length === 0
        ? []
        : await this.prisma.serviceRoleDef.findMany({
            where: { ...this.tenantContext.scope(), id: { in: roleIds } },
            select: { id: true, name: true },
          })
    const nameById = new Map(roles.map((r) => [r.id, r.name]))
    return rows.map(({ roleId, ...row }) => {
      const name = nameById.get(roleId)
      if (name === undefined) {
        throw new Error(`Rôle ${roleId} introuvable dans le service courant`)
      }
      return { ...row, role: { id: roleId, name } }
    })
  }

  async #withRole<T extends { roleId: string }>(row: T | null) {
    return row ? ((await this.#withRoles([row]))[0] ?? null) : null
  }

  async findServiceMembers(): Promise<ServiceMemberRow[]> {
    const { establishmentId, serviceId } = this.tenantContext.scope()
    return await this.#withRoles(
      await this.prisma.serviceMembership.findMany({
        where: { establishmentId, serviceId },
        select: this.serviceMemberSelect,
        orderBy: { createdAt: 'asc' },
      }),
    )
  }

  async findTaskMembers(): Promise<ServiceMemberRow[]> {
    const { establishmentId, serviceId } = this.tenantContext.scope()
    const rows = await this.prisma.serviceMembership.findMany({
      where: {
        establishmentId,
        serviceId,
        roleDef: { permissions: { has: 'tasks:read' } },
      },
      select: this.serviceMemberSelect,
      orderBy: { createdAt: 'asc' },
    })
    return await this.#withRoles(rows)
  }

  async findActiveAdminUserIds(): Promise<string[]> {
    const rows = await this.prisma.establishmentMembership.findMany({
      where: {
        ...this.establishmentScope,
        role: 'ADMIN',
        user: { deactivatedAt: null },
      },
      select: { userId: true },
    })
    return rows.map((r) => r.userId)
  }

  async setServiceSoignants(
    serviceMembershipId: string,
    soignantIds: string[],
  ): Promise<ServiceMemberRow | null> {
    const { establishmentId, serviceId } = this.tenantContext.scope()
    const where = { id: serviceMembershipId, establishmentId, serviceId }
    const { count } = await this.prisma.serviceMembership.updateMany({
      where,
      data: { soignantIds },
    })
    if (count === 0) {
      return null
    }
    return await this.#withRole(
      await this.prisma.serviceMembership.findFirst({
        where,
        select: this.serviceMemberSelect,
      }),
    )
  }

  async findServiceMemberByID(
    serviceMembershipId: string,
  ): Promise<ServiceMemberRow | null> {
    const { establishmentId, serviceId } = this.tenantContext.scope()
    return await this.#withRole(
      await this.prisma.serviceMembership.findFirst({
        where: { id: serviceMembershipId, establishmentId, serviceId },
        select: this.serviceMemberSelect,
      }),
    )
  }

  async findServiceMemberByMembership(
    establishmentMembershipId: string,
  ): Promise<ServiceMemberRow | null> {
    const { establishmentId, serviceId } = this.tenantContext.scope()
    return await this.#withRole(
      await this.prisma.serviceMembership.findFirst({
        where: { establishmentMembershipId, establishmentId, serviceId },
        select: this.serviceMemberSelect,
      }),
    )
  }

  // `client` optionnel, meme raison que `create` plus bas : l'affectation d'un compte
  // fraichement cree partage le sort de sa creation et de l'emission de son lien.
  async addServiceMember(
    establishmentMembershipId: string,
    roleId: string,
    soignantIds: string[] = [],
    client: PrimaTransactionClient = this.prisma,
  ): Promise<ServiceMemberRow> {
    const { establishmentId, serviceId } = this.tenantContext.scope()
    try {
      const row = await client.serviceMembership.create({
        data: {
          establishmentMembershipId,
          serviceId,
          establishmentId,
          roleId,
          soignantIds,
        },
        select: this.serviceMemberSelect,
      })
      return (await this.#withRoles([row]))[0] as ServiceMemberRow
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'ServiceMembership',
        error: err,
      })
    }
  }

  async setServiceRole(
    serviceMembershipId: string,
    roleId: string,
  ): Promise<ServiceMemberRow | null> {
    const { establishmentId, serviceId } = this.tenantContext.scope()
    const where = { id: serviceMembershipId, establishmentId, serviceId }
    const { count } = await this.prisma.serviceMembership.updateMany({
      where,
      data: { roleId },
    })
    if (count === 0) {
      return null
    }
    return await this.#withRole(
      await this.prisma.serviceMembership.findFirst({
        where,
        select: this.serviceMemberSelect,
      }),
    )
  }

  async deleteServiceMember(serviceMembershipId: string): Promise<void> {
    const { establishmentId, serviceId } = this.tenantContext.scope()
    await this.prisma.serviceMembership.deleteMany({
      where: { id: serviceMembershipId, establishmentId, serviceId },
    })
  }

  private get rowInclude() {
    const { establishmentId } = this.establishmentScope
    return {
      user: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          deactivatedAt: true,
          lastLoginAt: true,
        },
      },
      serviceMemberships: {
        where: { establishmentId },
        select: { serviceId: true, roleId: true, soignantIds: true },
      },
    } as const
  }

  findAll(): Promise<MembershipRow[]> {
    return this.prisma.establishmentMembership.findMany({
      where: this.establishmentScope,
      include: this.rowInclude,
      orderBy: { createdAt: 'asc' },
    })
  }

  async findByID(id: string): Promise<MembershipRow> {
    try {
      return await this.prisma.establishmentMembership.findUniqueOrThrow({
        where: { id_establishmentId: { id, ...this.establishmentScope } },
        include: this.rowInclude,
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Membership',
        error: err,
      })
    }
  }

  findByUserID(userId: string): Promise<MembershipRow | null> {
    return this.prisma.establishmentMembership.findFirst({
      where: { userId, ...this.establishmentScope },
      include: this.rowInclude,
    })
  }

  // Seuls les administrateurs encore actifs comptent : un compte désactivé ne
  // peut plus administrer l'établissement.
  countAdmins(): Promise<number> {
    return this.prisma.establishmentMembership.count({
      where: {
        ...this.establishmentScope,
        role: 'ADMIN',
        user: { deactivatedAt: null },
      },
    })
  }

  // « Rattaché ailleurs ? », un booléen et rien d'autre, à la place de l'arbre complet des
  // appartenances (refusé sous tenant). La question porte sur les autres établissements : traversée
  // déclarée sous `runAsSystem`, bornes vérifiées par repository-scope.test.ts. Établissement courant
  // lu avant le mode système, `await` à l'intérieur du rappel.
  async estRattacheAilleurs(userId: string): Promise<boolean> {
    const { establishmentId } = this.establishmentScope
    return await this.tenantContext.runAsSystem(async () => {
      const count = await this.prisma.establishmentMembership.count({
        where: { userId, establishmentId: { not: establishmentId } },
      })
      return count > 0
    })
  }

  // Booléen. L'administration d'établissement n'a pas de service courant : mode système, borné par
  // l'établissement lu avant.
  async soignantsDuService(
    soignantIds: string[],
    serviceId: string,
  ): Promise<boolean> {
    const { establishmentId } = this.establishmentScope
    const ids = [...new Set(soignantIds)]
    return await this.tenantContext.runAsSystem(async () => {
      const count = await this.prisma.soignant.count({
        where: { id: { in: ids }, serviceId, establishmentId },
      })
      return count === ids.length
    })
  }

  async serviceExists(serviceId: string): Promise<boolean> {
    const count = await this.prisma.service.count({
      where: { id: serviceId, ...this.establishmentScope, deactivatedAt: null },
    })
    return count > 0
  }

  // `client` : même transaction que la création du compte et l'émission du lien.
  async create(
    { services, ...params }: MembershipCreateRepo,
    client: PrimaTransactionClient = this.prisma,
  ): Promise<MembershipRow> {
    const { establishmentId } = this.establishmentScope
    try {
      return await client.establishmentMembership.create({
        data: {
          ...params,
          establishmentId,
          serviceMemberships: {
            create: services.map((service) => ({
              serviceId: service.serviceId,
              roleId: service.roleId,
              soignantIds: service.soignantIds ?? [],
              establishmentId,
            })),
          },
        },
        include: this.rowInclude,
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Membership',
        error: err,
      })
    }
  }

  async update(
    id: string,
    { services, ...params }: MembershipUpdateRepo,
  ): Promise<MembershipRow> {
    const { establishmentId } = this.establishmentScope
    const include = this.rowInclude
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Vérifie l'appartenance à l'établissement courant avant de toucher
        // aux affectations de service.
        await tx.establishmentMembership.findUniqueOrThrow({
          where: { id_establishmentId: { id, establishmentId } },
        })
        if (services) {
          // Différentiel plutôt que tout effacer : une affectation conservée garde son soignant, que cet
          // écran ne connaît pas.
          const existantes = await tx.serviceMembership.findMany({
            where: { establishmentMembershipId: id, establishmentId },
            select: { serviceId: true },
          })
          const voulues = new Set(services.map((service) => service.serviceId))
          const retirees = existantes
            .map((a) => a.serviceId)
            .filter((serviceId) => !voulues.has(serviceId))
          if (retirees.length > 0) {
            await tx.serviceMembership.deleteMany({
              where: {
                establishmentMembershipId: id,
                establishmentId,
                serviceId: { in: retirees },
              },
            })
          }
          const deja = new Set(existantes.map((a) => a.serviceId))
          for (const service of services) {
            if (deja.has(service.serviceId)) {
              await tx.serviceMembership.updateMany({
                where: {
                  establishmentMembershipId: id,
                  establishmentId,
                  serviceId: service.serviceId,
                },
                // `soignantIds` absent : le rattachement existant est garde.
                data: {
                  roleId: service.roleId,
                  ...(service.soignantIds !== undefined && {
                    soignantIds: service.soignantIds,
                  }),
                },
              })
            } else {
              await tx.serviceMembership.create({
                data: {
                  establishmentMembershipId: id,
                  serviceId: service.serviceId,
                  roleId: service.roleId,
                  soignantIds: service.soignantIds ?? [],
                  establishmentId,
                },
              })
            }
          }
        }
        return await tx.establishmentMembership.update({
          where: { id_establishmentId: { id, establishmentId } },
          data: params,
          include,
        })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Membership',
        error: err,
      })
    }
  }

  async delete(id: string): Promise<void> {
    const { establishmentId } = this.establishmentScope
    await this.prisma.establishmentMembership.deleteMany({
      where: { id, establishmentId },
    })
  }
}

export { MembershipRepository }
