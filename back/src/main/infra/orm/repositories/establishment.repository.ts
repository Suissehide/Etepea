import type { IocContainer } from '../../../types/application/ioc'
import type { PrimaTransactionClient } from '../../../types/infra/orm/client'
import type { PlatformAccessLogPage } from '../../../types/infra/orm/repositories/activityLog.repository.interface'
import type {
  EstablishmentCounters,
  EstablishmentMemberRow,
  EstablishmentMembershipRow,
  EstablishmentRepositoryInterface,
  EstablishmentServiceRow,
} from '../../../types/infra/orm/repositories/establishment.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import { choosePrincipalAdmin } from '../../../utils/principal-admin'
import type { PostgresPrismaClient } from '../postgres-client'

// Repli défensif : un diagnostic de super-admin doit survivre à une incohérence.
const UNRESOLVED_ACCOUNT_EMAIL = ''

class EstablishmentRepository implements EstablishmentRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly errorHandler: ErrorHandlerInterface
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, errorHandler, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.errorHandler = errorHandler
    this.tenantContext = tenantContext
  }

  async create(name: string, client: PrimaTransactionClient = this.prisma) {
    try {
      return await client.establishment.create({ data: { name } })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Establishment',
        error: err,
      })
    }
  }

  // Seule écriture superadmin sur un modèle d'établissement. `runAsSuperAdmin` gardé même sous un
  // appelant qui l'a déjà ouvert : réentrant, et la méthode reste sûre seule.
  async attachAdmin(
    establishmentId: string,
    userId: string,
    client: PrimaTransactionClient = this.prisma,
  ) {
    try {
      return await this.tenantContext.runAsSuperAdmin(async () => {
        return await client.establishmentMembership.create({
          data: { establishmentId, userId, role: 'ADMIN' },
        })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'EstablishmentMembership',
        error: err,
      })
    }
  }

  // Lecture nue d'un modèle global, sans contexte — comme `create` ci-dessus.
  async findAll() {
    try {
      return await this.prisma.establishment.findMany({
        orderBy: { createdAt: 'asc' },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Establishment',
        error: err,
      })
    }
  }

  async findByIdOrThrow(id: string) {
    try {
      return await this.prisma.establishment.findUniqueOrThrow({
        where: { id },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Establishment',
        error: err,
      })
    }
  }

  // Sans `runAsSuperAdmin`, l'`update` tomberait sous NO_CONTEXT_GLOBAL_OPERATIONS (500).
  async rename(id: string, name: string) {
    try {
      return await this.tenantContext.runAsSuperAdmin(async () => {
        return await this.prisma.establishment.update({
          where: { id },
          data: { name },
        })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Establishment',
        error: err,
      })
    }
  }

  async setPrincipalAdmin(id: string, userId: string) {
    try {
      return await this.tenantContext.runAsSuperAdmin(async () => {
        return await this.prisma.establishment.update({
          where: { id },
          data: { principalAdminId: userId },
        })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Establishment',
        error: err,
      })
    }
  }

  async setDeactivated(id: string, deactivated: boolean) {
    try {
      return await this.tenantContext.runAsSuperAdmin(async () => {
        return await this.prisma.establishment.update({
          where: { id },
          data: { deactivatedAt: deactivated ? new Date() : null },
        })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Establishment',
        error: err,
      })
    }
  }

  async findManyByIds(ids: string[]) {
    if (ids.length === 0) {
      return []
    }
    try {
      return await this.prisma.establishment.findMany({
        where: { id: { in: ids } },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Establishment',
        error: err,
      })
    }
  }

  // Compteurs d'un établissement, sous superadmin. Seul `Patient.count` est déclaré : un nombre, jamais
  // une ligne. Services et comptes désactivés exclus. Les utilisateurs sont lus à part et joints en
  // mémoire (un `include` vers `User` est refusé). `lastActivityAt` vient de l'ActivityLog de cet
  // établissement, pas de `User.lastLoginAt`.
  async countersFor(
    establishmentId: string,
    principalAdminId: string | null,
  ): Promise<EstablishmentCounters> {
    try {
      return await this.tenantContext.runAsSuperAdmin(async () => {
        const [serviceCount, patientCount, memberships, latestActivity] =
          await Promise.all([
            this.prisma.service.count({
              where: { establishmentId, deactivatedAt: null },
            }),
            this.prisma.patient.count({ where: { establishmentId } }),
            this.prisma.establishmentMembership.findMany({
              where: { establishmentId },
              select: { userId: true, role: true, createdAt: true },
              // Départage déterministe, voir `PrincipalAdmin`.
              orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
            }),
            this.prisma.activityLog.findMany({
              where: { establishmentId },
              select: { createdAt: true },
              orderBy: { createdAt: 'desc' },
              take: 1,
            }),
          ])

        const userIds = [...new Set(memberships.map((m) => m.userId))]
        const users = userIds.length
          ? await this.prisma.user.findMany({
              where: { id: { in: userIds } },
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                deactivatedAt: true,
              },
            })
          : []
        const userById = new Map(users.map((u) => [u.id, u]))

        const accountCount = [...userById.values()].filter(
          (u) => u.deactivatedAt === null,
        ).length

        const principalAdmin = choosePrincipalAdmin(
          memberships.flatMap((membership) => {
            const user = userById.get(membership.userId)
            return user ? [{ ...user, role: membership.role }] : []
          }),
          principalAdminId,
        )

        const lastActivityAt = latestActivity[0]?.createdAt ?? null

        return {
          serviceCount,
          accountCount,
          patientCount,
          principalAdmin,
          lastActivityAt,
        }
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Establishment',
        error: err,
      })
    }
  }

  // Petite duplication du `count` de `countersFor`, pour garder l'appel dans son `runAsSuperAdmin`.
  async patientCountFor(establishmentId: string): Promise<number> {
    try {
      return await this.tenantContext.runAsSuperAdmin(async () => {
        return await this.prisma.patient.count({ where: { establishmentId } })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Patient',
        error: err,
      })
    }
  }

  // Rattachements d'un compte ; les noms d'établissement sont résolus à part, jamais par `include`.
  async membershipsForUser(
    userId: string,
  ): Promise<EstablishmentMembershipRow[]> {
    try {
      return await this.tenantContext.runAsSuperAdmin(async () => {
        return await this.prisma.establishmentMembership.findMany({
          where: { userId },
          select: {
            id: true,
            userId: true,
            establishmentId: true,
            role: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'EstablishmentMembership',
        error: err,
      })
    }
  }

  // Désactivés compris : l'écran de diagnostic doit les montrer.
  async servicesFor(
    establishmentId: string,
  ): Promise<EstablishmentServiceRow[]> {
    try {
      return await this.tenantContext.runAsSuperAdmin(async () => {
        return await this.prisma.service.findMany({
          where: { establishmentId },
          select: {
            id: true,
            name: true,
            createdAt: true,
            deactivatedAt: true,
          },
          orderBy: { createdAt: 'asc' },
        })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Service',
        error: err,
      })
    }
  }

  // Désactivés compris. Utilisateurs lus à part et joints en mémoire.
  async membersFor(establishmentId: string): Promise<EstablishmentMemberRow[]> {
    try {
      return await this.tenantContext.runAsSuperAdmin(async () => {
        const memberships = await this.prisma.establishmentMembership.findMany({
          where: { establishmentId },
          select: { id: true, userId: true, role: true, createdAt: true },
          orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
        })
        const serviceMemberships = await this.prisma.serviceMembership.findMany(
          {
            where: { establishmentId },
            select: { establishmentMembershipId: true, serviceId: true },
          },
        )

        const userIds = [...new Set(memberships.map((m) => m.userId))]
        const users = userIds.length
          ? await this.prisma.user.findMany({
              where: { id: { in: userIds } },
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                deactivatedAt: true,
                lastLoginAt: true,
              },
            })
          : []
        const userById = new Map(users.map((u) => [u.id, u]))

        return memberships.map((membership) => {
          const user = userById.get(membership.userId)
          return {
            id: membership.userId,
            email: user?.email ?? UNRESOLVED_ACCOUNT_EMAIL,
            firstName: user?.firstName ?? null,
            lastName: user?.lastName ?? null,
            role: membership.role,
            createdAt: membership.createdAt,
            deactivatedAt: user?.deactivatedAt ?? null,
            lastLoginAt: user?.lastLoginAt ?? null,
            serviceIds: serviceMemberships
              .filter((sm) => sm.establishmentMembershipId === membership.id)
              .map((sm) => sm.serviceId),
          }
        })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'EstablishmentMembership',
        error: err,
      })
    }
  }

  // Journal de l'établissement, paginé. `userFirstName`/`userLastName` désignent l'auteur, jamais un
  // patient. `getById` passe `pageSize: 1` pour la dernière activité.
  async activityLogFor(
    establishmentId: string,
    { page, pageSize }: { page: number; pageSize: number },
  ): Promise<PlatformAccessLogPage> {
    const where = { establishmentId }
    try {
      return await this.tenantContext.runAsSuperAdmin(async () => {
        const [data, total] = await Promise.all([
          this.prisma.activityLog.findMany({
            where,
            omit: { restoreData: true },
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          this.prisma.activityLog.count({ where }),
        ])
        return { data, total }
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'ActivityLog',
        error: err,
      })
    }
  }
}

export { EstablishmentRepository }
