import type {
  Establishment,
  EstablishmentMembership,
  Service,
  ServiceMembership,
  User,
} from '../../../../../generated/client'
import type { ServiceRole } from '../../../../../generated/enums'
import type { NotificationPrefs } from '../../../../utils/notification-prefs'
import type { PrimaTransactionClient } from '../client'

export type UserEntityRepo = User
// Rôle d'une affectation, lu à part : le garde refuse l'include `roleDef` sans service de tenant.
export type MembershipRole = {
  id: string
  name: string
  preset: ServiceRole | null
  permissions: string[]
}
export type UserWithMemberships = User & {
  establishmentMemberships: (EstablishmentMembership & {
    establishment: Establishment & { services: Service[] }
    serviceMemberships: (ServiceMembership & {
      service: Service
      roleDef: MembershipRole
    })[]
  })[]
}
export type UserCreateEntityRepo = {
  email: string
  password: string
  firstName?: string
  lastName?: string
}
export type UserProfileUpdateRepo = { firstName?: string; lastName?: string }

export interface UserRepositoryInterface {
  findByID: (userId: string) => Promise<UserWithMemberships>
  // La ligne `User` seule. Sous tenant, utiliser celle-ci : `findByID` (connexion) franchit un pont que le garde-fou refuse.
  findIdentity: (userID: string) => Promise<UserEntityRepo>
  findByEmail: (email: string) => Promise<UserEntityRepo>
  // `client` optionnel : voir le commentaire équivalent
  // sur `AccessLinkRepositoryInterface`.
  create: (
    user: UserCreateEntityRepo,
    client?: PrimaTransactionClient,
  ) => Promise<UserEntityRepo>
  updateProfile: (
    userID: string,
    params: UserProfileUpdateRepo,
  ) => Promise<UserEntityRepo>
  updatePassword: (
    userID: string,
    password: string,
    options?: { revoke?: boolean },
  ) => Promise<void>
  revokeSessions: (userID: string) => Promise<void>
  // `client` optionnel : voir le commentaire sur
  // `grantSuperAdmin` ci-dessous — les deux partagent une transaction depuis
  // `UserDomain.bootstrapSuperAdmin`.
  delete: (userID: string) => Promise<void>
  setDeactivated: (
    userID: string,
    at: Date | null,
    client?: PrimaTransactionClient,
  ) => Promise<UserEntityRepo>
  // Posée à la connexion réussie, pour la colonne « dernier accès » du super-admin.
  recordLogin: (userID: string, at: Date) => Promise<void>
  // Seul point d'écriture de `isSuperAdmin`, sans route ni retrait. Sous transaction avec la ligne de
  // journal, pour qu'une promotion ne lui survive jamais seule.
  grantSuperAdmin: (
    userID: string,
    client?: PrimaTransactionClient,
  ) => Promise<UserEntityRepo>
  // `GET /me/notification-preferences`, sans contexte, complétées des défauts.
  findNotificationPrefs: (userId: string) => Promise<NotificationPrefs>
  // `PUT /me/notification-preferences` — même absence de contexte, `User.update`.
  setNotificationPrefs: (
    userId: string,
    prefs: NotificationPrefs,
  ) => Promise<void>
  // Dispatcher (sous tenant) et planificateur (systeme) : colonnes scalaires, jamais d'include d'appartenances.
  findNotificationPrefsMany: (
    userIds: string[],
  ) => Promise<Map<string, NotificationPrefs>>
}
