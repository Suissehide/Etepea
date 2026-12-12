import type { EstablishmentRole } from '../../../generated/enums'
import type {
  UserEntityRepo,
  UserWithMemberships,
} from '../infra/orm/repositories/user.repository.interface'

export type UserEntityDomain = UserWithMemberships
export type UserProfileUpdateDomain = { firstName?: string; lastName?: string }
export type PasswordChangeDomain = {
  currentPassword: string
  newPassword: string
}

// Rattachements et dates, jamais un contenu de dossier. Nom visible : un collègue, pas un patient.
export type AccountMembership = {
  establishmentId: string
  establishmentName: string
  role: EstablishmentRole
  createdAt: Date
}
export type AccountSearchResult = {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  deactivatedAt: Date | null
  lastLoginAt: Date | null
  memberships: AccountMembership[]
}

// Ce que cet appel a effectivement changé ; `false` tous deux sur un appel idempotent.
export type BootstrapSuperAdminResult = {
  user: UserEntityRepo
  granted: boolean
  reactivated: boolean
}

export interface UserDomainInterface {
  findByID: (userID: string) => Promise<UserEntityDomain>
  updateProfile: (
    userID: string,
    params: UserProfileUpdateDomain,
  ) => Promise<UserEntityRepo>
  changePassword: (
    userID: string,
    params: PasswordChangeDomain,
  ) => Promise<void>
  // Jamais de donnée de patient. 404 si l'adresse est inconnue.
  searchByEmail: (email: string) => Promise<AccountSearchResult>
  // Recours de la garde du jeton : réémet quel que soit le nombre d'établissements. 404 si inconnu,
  // 409 si désactivé.
  reissueAccessLink: (
    userID: string,
    issuedBy: string,
  ) => Promise<{ token: string }>
  // Suppression définitive. 409 sur soi-même ou un autre super-admin (retirer le drapeau d'abord).
  deleteAccount: (userID: string, deletedBy: string) => Promise<void>
  // Seule fonction qui pose `isSuperAdmin`, appelée par `scripts/bootstrap-super-admin.ts`. Adresse
  // inconnue refusée (pas de compte privilégié dormant). Réactive un compte désactivé, seul chemin de
  // retour d'un super-admin. Idempotente ; drapeau et journal dans une transaction.
  bootstrapSuperAdmin: (email: string) => Promise<BootstrapSuperAdminResult>
}
