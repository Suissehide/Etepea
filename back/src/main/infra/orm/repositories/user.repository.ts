import type { IocContainer } from '../../../types/application/ioc'
import type { PrimaTransactionClient } from '../../../types/infra/orm/client'
import type {
  MembershipRole,
  UserCreateEntityRepo,
  UserEntityRepo,
  UserProfileUpdateRepo,
  UserRepositoryInterface,
  UserWithMemberships,
} from '../../../types/infra/orm/repositories/user.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import { hashPassword } from '../../../utils/hash'
import {
  NEW_ACCOUNT_PREFS,
  type NotificationPrefs,
  normalizePrefs,
  withLiveServices,
} from '../../../utils/notification-prefs'
import type { PostgresPrismaClient } from '../postgres-client'

const roleOf = (
  roles: Map<string, MembershipRole>,
  roleId: string,
): MembershipRole => {
  const role = roles.get(roleId)
  if (!role) {
    throw new Error(`Rôle ${roleId} introuvable`)
  }
  return role
}

const membershipsInclude = {
  establishmentMemberships: {
    include: {
      // Services de l'établissement : un chef d'établissement (`ADMIN`) y accède tous, voir
      // `effectiveMemberships`.
      establishment: { include: { services: true } },
      serviceMemberships: { include: { service: true } },
    },
  },
} as const

class UserRepository implements UserRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly errorHandler: ErrorHandlerInterface
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, errorHandler, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.errorHandler = errorHandler
    this.tenantContext = tenantContext
  }

  async findByID(userID: string): Promise<UserWithMemberships> {
    try {
      const user = await this.prisma.user.findUniqueOrThrow({
        where: { id: userID },
        include: membershipsInclude,
      })
      const roles = await this.#rolesOf(
        user.establishmentMemberships.flatMap((m) =>
          m.serviceMemberships.map((sm) => sm.roleId),
        ),
      )
      return {
        ...user,
        establishmentMemberships: user.establishmentMemberships.map((m) => ({
          ...m,
          serviceMemberships: m.serviceMemberships.map((sm) => ({
            ...sm,
            roleDef: roleOf(roles, sm.roleId),
          })),
        })),
      }
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'User',
        error: err,
      })
    }
  }

  // La ligne `User` seule, sans l'arbre des appartenances (refusé sous tenant). « Rattaché ailleurs »
  // se demande à `MembershipRepository.estRattacheAilleurs`.
  async findIdentity(userID: string): Promise<UserEntityRepo> {
    try {
      return await this.prisma.user.findUniqueOrThrow({ where: { id: userID } })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'User',
        error: err,
      })
    }
  }

  async findByEmail(email: string): Promise<UserEntityRepo> {
    try {
      return await this.prisma.user.findUniqueOrThrow({
        where: { email },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'User',
        error: err,
      })
    }
  }

  async create(
    input: UserCreateEntityRepo,
    client: PrimaTransactionClient = this.prisma,
  ): Promise<UserEntityRepo> {
    const { password, ...user } = input
    const { hash, salt } = hashPassword(password)
    try {
      return await client.user.create({
        data: {
          ...user,
          salt,
          password: hash,
          notificationPrefs: NEW_ACCOUNT_PREFS,
        },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'User',
        error: err,
      })
    }
  }

  async updateProfile(
    userID: string,
    params: UserProfileUpdateRepo,
  ): Promise<UserEntityRepo> {
    try {
      return await this.prisma.user.update({
        where: { id: userID },
        data: params,
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'User',
        error: err,
      })
    }
  }

  // Un nouveau mot de passe révoque les sessions ouvertes ; un simple ré-hachage (`revoke: false`), non.
  async updatePassword(
    userID: string,
    password: string,
    { revoke = true }: { revoke?: boolean } = {},
  ): Promise<void> {
    const { hash, salt } = hashPassword(password)
    try {
      await this.prisma.user.update({
        where: { id: userID },
        data: {
          password: hash,
          salt,
          ...(revoke && { tokenVersion: { increment: 1 } }),
        },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'User',
        error: err,
      })
    }
  }

  async revokeSessions(userID: string): Promise<void> {
    try {
      await this.prisma.user.update({
        where: { id: userID },
        data: { tokenVersion: { increment: 1 } },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'User',
        error: err,
      })
    }
  }

  // `client` : transaction de `bootstrapSuperAdmin`.
  async setDeactivated(
    userID: string,
    at: Date | null,
    client: PrimaTransactionClient = this.prisma,
  ): Promise<UserEntityRepo> {
    try {
      return await client.user.update({
        where: { id: userID },
        data: { deactivatedAt: at },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'User',
        error: err,
      })
    }
  }

  // Les rattachements, liens et octrois partent en cascade.
  async delete(userID: string): Promise<void> {
    try {
      await this.tenantContext.runAsSuperAdmin(async () => {
        await this.prisma.user.delete({ where: { id: userID } })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'User',
        error: err,
      })
    }
  }

  // Chemin de connexion, sans contexte : déclaré dans NO_CONTEXT_GLOBAL_OPERATIONS.
  async recordLogin(userID: string, at: Date): Promise<void> {
    try {
      await this.prisma.user.update({
        where: { id: userID },
        data: { lastLoginAt: at },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'User',
        error: err,
      })
    }
  }

  // Seul appelant : `bootstrapSuperAdmin`, en mode système. `client` : même transaction que le journal.
  async grantSuperAdmin(
    userID: string,
    client: PrimaTransactionClient = this.prisma,
  ): Promise<UserEntityRepo> {
    try {
      return await client.user.update({
        where: { id: userID },
        data: { isSuperAdmin: true },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'User',
        error: err,
      })
    }
  }

  // Sans contexte (`GET /me/notification-preferences`) : `User.findUnique`, déjà déclaré.
  async findNotificationPrefs(userId: string): Promise<NotificationPrefs> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { notificationPrefs: true },
    })
    return normalizePrefs(user?.notificationPrefs)
  }

  // Sans contexte (`PUT /me/notification-preferences`) : `User.update`, déjà déclaré.
  async setNotificationPrefs(
    userId: string,
    prefs: NotificationPrefs,
  ): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { notificationPrefs: prefs },
    })
  }

  // Lecture plate de `User`, colonnes scalaires seulement : jamais d'include d'appartenances.
  async findNotificationPrefsMany(
    userIds: string[],
  ): Promise<Map<string, NotificationPrefs>> {
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, notificationPrefs: true },
    })
    const prefs = new Map(
      users.map((u) => [u.id, normalizePrefs(u.notificationPrefs)]),
    )
    const filtres = [...prefs]
      .filter(([, p]) => p.services !== null)
      .map(([id]) => id)
    if (filtres.length === 0) {
      return prefs
    }
    const actuels = await this.#currentServices(filtres)
    return new Map(
      [...prefs].map(([id, p]) => [
        id,
        withLiveServices(p, actuels.get(id) ?? []),
      ]),
    )
  }

  // Rôles des affectations du compte, tous établissements : lecture système bornée à ces ids, le garde exigeant un service de tenant.
  async #rolesOf(roleIds: string[]): Promise<Map<string, MembershipRole>> {
    if (roleIds.length === 0) {
      return new Map()
    }
    const rows = await this.tenantContext.runAsSystem(
      async () =>
        await this.prisma.serviceRoleDef.findMany({
          where: { id: { in: [...new Set(roleIds)] } },
          select: {
            id: true,
            name: true,
            preset: true,
            permissions: true,
          },
        }),
    )
    return new Map(rows.map((role) => [role.id, role]))
  }

  // Services actuels de ces comptes, tous etablissements : lecture systeme bornee aux comptes, rien n'en sort.
  #currentServices(userIds: string[]): Promise<Map<string, string[]>> {
    return this.tenantContext.runAsSystem(async () => {
      const rows = await this.prisma.serviceMembership.findMany({
        where: { establishmentMembership: { userId: { in: userIds } } },
        select: {
          serviceId: true,
          establishmentMembership: { select: { userId: true } },
        },
      })
      const byUser = new Map<string, string[]>()
      for (const r of rows) {
        const userId = r.establishmentMembership.userId
        byUser.set(userId, [...(byUser.get(userId) ?? []), r.serviceId])
      }
      return byUser
    })
  }
}

export { UserRepository }
