import Boom from '@hapi/boom'

import type { IocContainer } from '../../../types/application/ioc'
import type { LiveGrant } from '../../../types/domain/accessGrant.domain.interface'
import type {
  AccessGrantRepositoryInterface,
  CreateGrantRepo,
  EstablishmentGrantRow,
  SuperAdminGrantEntityRepo,
} from '../../../types/infra/orm/repositories/accessGrant.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import type { PostgresPrismaClient } from '../postgres-client'

class AccessGrantRepository implements AccessGrantRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly tenantContext: TenantContextInterface
  private readonly errorHandler: ErrorHandlerInterface

  constructor({ postgresOrm, tenantContext, errorHandler }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.tenantContext = tenantContext
    this.errorHandler = errorHandler
  }

  // `isSuperAdmin` relu ici à chaque appel, jamais accepté d'un appelant (contrat 2 de l'interface), hors
  // `runAsSuperAdmin` (`User` est global). Octroi, établissement et services lus séparément puis joints
  // en mémoire : un `include` franchirait le pont global refusé sous superadmin.
  async findForUser(userId: string): Promise<LiveGrant[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isSuperAdmin: true },
    })
    if (user?.isSuperAdmin !== true) {
      return []
    }
    return this.tenantContext.runAsSuperAdmin(async () => {
      const grants = await this.prisma.superAdminAccessGrant.findMany({
        where: { userId, revokedAt: null },
      })
      if (grants.length === 0) {
        return []
      }
      const establishmentIds = [
        ...new Set(grants.map((grant) => grant.establishmentId)),
      ]
      // Un établissement désactivé n'a plus lieu d'apparaître, octroi ou pas : même parti pris
      // que partout ailleurs dans le dépôt (« désactivé » est invisible).
      const establishments = await this.prisma.establishment.findMany({
        where: { id: { in: establishmentIds }, deactivatedAt: null },
      })
      const services = await this.prisma.service.findMany({
        where: {
          establishmentId: { in: establishmentIds },
          deactivatedAt: null,
        },
      })
      const establishmentById = new Map(establishments.map((e) => [e.id, e]))
      const servicesByEstablishment = new Map<
        string,
        { id: string; name: string }[]
      >()
      for (const service of services) {
        const liste = servicesByEstablishment.get(service.establishmentId) ?? []
        liste.push({ id: service.id, name: service.name })
        servicesByEstablishment.set(service.establishmentId, liste)
      }
      return grants.flatMap((grant): LiveGrant[] => {
        const establishment = establishmentById.get(grant.establishmentId)
        if (!establishment) {
          return []
        }
        return [
          {
            establishmentId: grant.establishmentId,
            establishmentName: establishment.name,
            expiresAt: grant.expiresAt,
            revokedAt: grant.revokedAt,
            services: servicesByEstablishment.get(grant.establishmentId) ?? [],
          },
        ]
      })
    })
  }

  // Déclarée seulement sous superadmin.
  create(params: CreateGrantRepo): Promise<SuperAdminGrantEntityRepo> {
    return this.tenantContext.runAsSuperAdmin(async () => {
      try {
        return await this.prisma.superAdminAccessGrant.create({ data: params })
      } catch (err) {
        throw this.errorHandler.boomErrorFromPrismaError({
          entityName: 'SuperAdminAccessGrant',
          error: err,
        })
      }
    })
  }

  // Vivant : voir l'interface.
  hasLiveGrant(
    userId: string,
    establishmentId: string,
    now: Date,
  ): Promise<boolean> {
    return this.tenantContext.runAsSuperAdmin(async () => {
      const count = await this.prisma.superAdminAccessGrant.count({
        where: {
          userId,
          establishmentId,
          revokedAt: null,
          expiresAt: { gt: now },
        },
      })
      return count > 0
    })
  }

  // `update` qui pose `revokedAt`, jamais `delete`. Titulaire seul, première date conservée.
  async revoke(id: string, callerId: string, at: Date): Promise<void> {
    await this.tenantContext.runAsSuperAdmin(async () => {
      const grant = await this.prisma.superAdminAccessGrant.findUnique({
        where: { id },
      })
      if (!grant || grant.userId !== callerId) {
        throw Boom.notFound()
      }
      if (grant.revokedAt !== null) {
        // Déjà révoqué : no-op, la PREMIÈRE date reste — voir le commentaire sur l'interface.
        return
      }
      try {
        await this.prisma.superAdminAccessGrant.update({
          where: { id },
          data: { revokedAt: at },
        })
      } catch (err) {
        throw this.errorHandler.boomErrorFromPrismaError({
          entityName: 'SuperAdminAccessGrant',
          error: err,
        })
      }
    })
  }

  // Sous contexte tenant réel, sans `runAsSuperAdmin`. `include: { user }` est global vers global, permis
  // hors superadmin. L'établissement vient du contexte.
  findForEstablishment(): Promise<EstablishmentGrantRow[]> {
    const { establishmentId } = this.tenantContext.establishmentScope()
    return this.prisma.superAdminAccessGrant
      .findMany({
        where: { establishmentId },
        orderBy: { grantedAt: 'desc' },
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
        },
      })
      .then((rows) =>
        rows.map((row) => ({
          id: row.id,
          reason: row.reason,
          grantedAt: row.grantedAt,
          expiresAt: row.expiresAt,
          revokedAt: row.revokedAt,
          grantedBy: row.user,
        })),
      )
  }
}

export { AccessGrantRepository }
