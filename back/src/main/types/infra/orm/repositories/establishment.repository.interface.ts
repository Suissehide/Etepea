import type {
  Establishment,
  EstablishmentMembership,
} from '../../../../../generated/client'
import type { EstablishmentRole } from '../../../../../generated/enums'
import type { PrimaTransactionClient } from '../client'
import type { PlatformAccessLogPage } from './activityLog.repository.interface'

export type EstablishmentEntityRepo = Establishment

// Premier administrateur encore actif, `null` s'il n'y en a plus. Nom visible : c'est un collègue,
// pas un patient, et le support en a besoin. Départage par `createdAt` puis `userId` pour un ordre
// déterministe.
export type FirstAdmin = {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
} | null

// `serviceCount` et `accountCount` excluent les désactivés, comme `firstAdmin` : la question est
// « l'établissement est-il vivant ». `lastActivityAt` vient de l'`ActivityLog` de cet établissement ;
// il ignore les consultations seules et redevient `null` après la purge à douze mois.
export type EstablishmentCounters = {
  serviceCount: number
  accountCount: number
  patientCount: number
  firstAdmin: FirstAdmin
  lastActivityAt: Date | null
}

export type EstablishmentListRow = EstablishmentEntityRepo &
  EstablishmentCounters

// Les listes montrent tout, désactivés compris ; seuls les compteurs comptent l'utilisable.
export type EstablishmentServiceRow = {
  id: string
  name: string
  createdAt: Date
  deactivatedAt: Date | null
}

// Un membre vu depuis l'établissement. Nom visible, comme `FirstAdmin`.
export type EstablishmentMemberRow = {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  role: EstablishmentRole
  createdAt: Date
  deactivatedAt: Date | null
}

// Le journal se lit par sa route paginée, pas dans le détail.
export type EstablishmentDetail = EstablishmentListRow & {
  services: EstablishmentServiceRow[]
  members: EstablishmentMemberRow[]
}

// Rattachement brut d'un compte, sans données utilisateur. Le nom de l'établissement est lu à part,
// jamais par `include`.
export type EstablishmentMembershipRow = {
  id: string
  userId: string
  establishmentId: string
  role: EstablishmentRole
  createdAt: Date
}

export interface EstablishmentRepositoryInterface {
  // `client` : la transaction de `createWithFirstAdmin`, qui englobe compte, rattachement et lien.
  create: (
    name: string,
    client?: PrimaTransactionClient,
  ) => Promise<EstablishmentEntityRepo>
  // Modèle d'établissement sans tenant courant : passe par le contexte superadmin.
  attachAdmin: (
    establishmentId: string,
    userId: string,
    client?: PrimaTransactionClient,
  ) => Promise<EstablishmentMembership>
  // Lecture nue, sans contexte : `Establishment` est global.
  findAll: () => Promise<EstablishmentEntityRepo[]>
  findByIdOrThrow: (id: string) => Promise<EstablishmentEntityRepo>
  findManyByIds: (ids: string[]) => Promise<EstablishmentEntityRepo[]>
  rename: (id: string, name: string) => Promise<EstablishmentEntityRepo>
  setDeactivated: (
    id: string,
    deactivated: boolean,
  ) => Promise<EstablishmentEntityRepo>
  // Voir `EstablishmentCounters`.
  countersFor: (establishmentId: string) => Promise<EstablishmentCounters>
  // Tous les rattachements d'un compte, via le contexte superadmin.
  membershipsForUser: (userId: string) => Promise<EstablishmentMembershipRow[]>
  // `getById` dérive ses compteurs de ces listes plutôt que de relire via `countersFor`.
  servicesFor: (establishmentId: string) => Promise<EstablishmentServiceRow[]>
  membersFor: (establishmentId: string) => Promise<EstablishmentMemberRow[]>
  // `getById` demande `pageSize: 1` : la tête de la première page est `lastActivityAt`.
  activityLogFor: (
    establishmentId: string,
    params: { page: number; pageSize: number },
  ) => Promise<PlatformAccessLogPage>
  // Seule lecture que `getById` ne peut pas dériver (`Patient.findMany` n'est pas déclaré).
  patientCountFor: (establishmentId: string) => Promise<number>
}
