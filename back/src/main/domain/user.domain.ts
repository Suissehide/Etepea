import Boom from '@hapi/boom'

import type { IocContainer } from '../types/application/ioc'
import type { AccessLinkDomainInterface } from '../types/domain/accessLink.domain.interface'
import type {
  AccountSearchResult,
  BootstrapSuperAdminResult,
  PasswordChangeDomain,
  UserDomainInterface,
  UserEntityDomain,
  UserProfileUpdateDomain,
} from '../types/domain/user.domain.interface'
import type { PostgresORMInterface } from '../types/infra/orm/client'
import type { ActivityLogRepositoryInterface } from '../types/infra/orm/repositories/activityLog.repository.interface'
import type { EstablishmentRepositoryInterface } from '../types/infra/orm/repositories/establishment.repository.interface'
import type {
  UserEntityRepo,
  UserRepositoryInterface,
} from '../types/infra/orm/repositories/user.repository.interface'
import type { TenantContextInterface } from '../types/utils/tenant-context'
import {
  SUPER_ADMIN_GRANTED,
  SUPER_ADMIN_REACTIVATED,
} from '../utils/activity-log-actions'
import type { AppEventBus } from '../utils/app-event-bus'
import { verifyPassword } from '../utils/hash'

// Repli défensif : un diagnostic de super-admin doit survivre à une incohérence.
const UNRESOLVED_ESTABLISHMENT_NAME = ''

// Un compte désactivé ne pourrait pas consommer le lien, et l'émission invaliderait ses liens actifs.
const DEACTIVATED_ACCOUNT =
  'This account is deactivated; its access link cannot be reissued'

const SUPER_ADMIN_NOT_DELETABLE = 'A super-admin account cannot be deleted'

const UNKNOWN_EMAIL = 'No account with this email'

// Acteur du journal pour un script : ni acteur inventé, ni le compte promu (il ne s'est pas promu
// lui-même). Le `:` le rend incapable d'être un cuid.
const CLI_ACTOR = 'cli:bootstrap-super-admin'

class UserDomain implements UserDomainInterface {
  private readonly userRepository: UserRepositoryInterface
  private readonly establishmentRepository: EstablishmentRepositoryInterface
  private readonly accessLinkDomain: AccessLinkDomainInterface
  private readonly activityLogRepository: ActivityLogRepositoryInterface
  private readonly tenantContext: TenantContextInterface
  private readonly postgresOrm: PostgresORMInterface
  private readonly appEventBus: AppEventBus

  constructor({
    userRepository,
    establishmentRepository,
    accessLinkDomain,
    activityLogRepository,
    tenantContext,
    postgresOrm,
    appEventBus,
  }: IocContainer) {
    this.userRepository = userRepository
    this.establishmentRepository = establishmentRepository
    this.accessLinkDomain = accessLinkDomain
    this.activityLogRepository = activityLogRepository
    this.tenantContext = tenantContext
    this.postgresOrm = postgresOrm
    this.appEventBus = appEventBus
  }

  findByID(userID: string): Promise<UserEntityDomain> {
    return this.userRepository.findByID(userID)
  }

  updateProfile(
    userID: string,
    params: UserProfileUpdateDomain,
  ): Promise<UserEntityRepo> {
    return this.userRepository.updateProfile(userID, params)
  }

  async changePassword(
    userID: string,
    { currentPassword, newPassword }: PasswordChangeDomain,
  ): Promise<void> {
    const user = await this.userRepository.findByID(userID)
    const valid = await verifyPassword({
      password: currentPassword,
      salt: user.salt,
      hash: user.password,
    })
    if (!valid) {
      throw Boom.forbidden('Current password is incorrect')
    }
    await this.userRepository.updatePassword(userID, newPassword)
  }

  // Message propre plutôt que le « User with this ID doesn't exist » générique. Rattachements et noms
  // d'établissement lus séparément et joints en mémoire, jamais par `include`.
  async searchByEmail(email: string): Promise<AccountSearchResult> {
    const user = await this.userRepository
      .findByEmail(email)
      .catch((err: unknown) => {
        if (Boom.isBoom(err) && err.output.statusCode === 404) {
          throw Boom.notFound('No account with this email')
        }
        throw err
      })
    const memberships = await this.establishmentRepository.membershipsForUser(
      user.id,
    )
    const establishmentIds = [
      ...new Set(memberships.map((m) => m.establishmentId)),
    ]
    const establishments =
      await this.establishmentRepository.findManyByIds(establishmentIds)
    const nameById = new Map(establishments.map((e) => [e.id, e.name]))

    return {
      id: user.id,
      email: user.email,
      // Nom visible, comme partout où le super-admin regarde.
      firstName: user.firstName,
      lastName: user.lastName,
      deactivatedAt: user.deactivatedAt,
      lastLoginAt: user.lastLoginAt,
      memberships: memberships.map((m) => ({
        establishmentId: m.establishmentId,
        establishmentName:
          nameById.get(m.establishmentId) ?? UNRESOLVED_ESTABLISHMENT_NAME,
        role: m.role,
        createdAt: m.createdAt,
      })),
    }
  }

  // Recours de la garde du jeton (`assertIssuableToken`) : pas de garde de comptage, le super-admin
  // traverse légitimement les établissements. Compte lu avant toute écriture.
  async reissueAccessLink(
    userID: string,
    issuedBy: string,
  ): Promise<{ token: string }> {
    const user = await this.userRepository.findByID(userID)
    if (user.deactivatedAt !== null) {
      throw Boom.conflict(DEACTIVATED_ACCOUNT)
    }
    const accessLink = await this.accessLinkDomain.issue(user.id, issuedBy)
    // `issuedBy` vient de la requête : aucune route `/super-admin` n'a de contexte de tenant.
    this.appEventBus.emit('user.accessLinkReissued', {
      userID: issuedBy,
      targetUserId: user.id,
    })
    this.accessLinkDomain.sendInvitation({
      email: user.email,
      token: accessLink.token,
    })
    return accessLink
  }

  async deleteAccount(userID: string, deletedBy: string): Promise<void> {
    const user = await this.userRepository.findIdentity(userID)
    if (user.id === deletedBy || user.isSuperAdmin) {
      throw Boom.conflict(SUPER_ADMIN_NOT_DELETABLE)
    }
    await this.userRepository.delete(user.id)
    this.appEventBus.emit('user.deleted', {
      userID: deletedBy,
      targetUserId: user.id,
      detail: user.email,
    })
  }

  // Hors requête, d'où `runAsSystem` (ActivityLog est un modèle d'établissement). Le journal est écrit
  // directement et attendu, pas via le bus : un script peut se terminer avant une écriture non attendue.
  // Drapeau et journal dans une seule transaction : avec l'idempotence, un journal raté ne pourrait
  // plus jamais être rejoué.
  async bootstrapSuperAdmin(email: string): Promise<BootstrapSuperAdminResult> {
    return await this.tenantContext.runAsSystem(async () => {
      const user = await this.userRepository
        .findByEmail(email)
        .catch((err: unknown) => {
          if (Boom.isBoom(err) && err.output.statusCode === 404) {
            throw Boom.notFound(UNKNOWN_EMAIL)
          }
          throw err
        })

      const wasSuperAdmin = user.isSuperAdmin
      const wasDeactivated = user.deactivatedAt !== null

      if (wasSuperAdmin && !wasDeactivated) {
        // Idempotent : rien à changer, ni transaction ni journal.
        return { user, granted: false, reactivated: false }
      }

      const current = await this.postgresOrm.executeWithTransactionClient(
        async (tx) => {
          // Chaque écriture rend l'entité à jour : on garde la dernière.
          let latest = user

          if (!wasSuperAdmin) {
            latest = await this.userRepository.grantSuperAdmin(user.id, tx)
            await this.activityLogRepository.create(
              {
                userID: CLI_ACTOR,
                userFirstName: null,
                userLastName: null,
                action: SUPER_ADMIN_GRANTED,
                entityType: 'user',
                entityID: user.id,
              },
              tx,
            )
          }

          if (wasDeactivated) {
            latest = await this.userRepository.setDeactivated(user.id, null, tx)
            await this.activityLogRepository.create(
              {
                userID: CLI_ACTOR,
                userFirstName: null,
                userLastName: null,
                action: SUPER_ADMIN_REACTIVATED,
                entityType: 'user',
                entityID: user.id,
              },
              tx,
            )
          }

          return latest
        },
      )

      return {
        user: current,
        granted: !wasSuperAdmin,
        reactivated: wasDeactivated,
      }
    })
  }
}

export { UserDomain }
