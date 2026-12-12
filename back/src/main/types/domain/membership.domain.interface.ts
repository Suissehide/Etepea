import type { EstablishmentRole } from '../../../generated/enums'
import type {
  MembershipRow,
  MembershipUpdateRepo,
  ServiceAssignment,
  ServiceMemberRow,
} from '../infra/orm/repositories/membership.repository.interface'

// Miroir des types du repository : le domaine n'ajoute ni ne retire de
// colonne, il ajoute les règles métier (dernier administrateur, soi-même).
export type MembershipRowDomain = MembershipRow
export type ServiceAssignmentDomain = ServiceAssignment
export type MembershipUpdateDomain = MembershipUpdateRepo
export type MembershipAddByEmailDomain = {
  email: string
  role: EstablishmentRole
  services: ServiceAssignment[]
}

// Inviter un membre : crée le compte s'il n'existe pas, le rattache s'il existe — jamais
// d'écrasement (ni le nom, ni le mot de passe). Un compte déjà en poste ailleurs est rattaché
// sans lien (`accessLink: null`) et prévenu par e-mail.
export type MembershipCreateAccountDomain = MembershipAddByEmailDomain & {
  firstName?: string
  lastName?: string
}

// `member` est la ligne complète ; la route la projette pour qu'aucune valeur stockée ne serve d'oracle.
export type MembershipCreateAccountResult = {
  member: MembershipRowDomain
  accessLink: { token: string } | null
}

export type ServiceMemberRowDomain = ServiceMemberRow

// Inviter dans le SERVICE courant : le service n'est jamais soumis (il vient du tenant resolu),
// et le role d'etablissement non plus — un coordinateur ne rattache qu'en `MEMBER`.
export type ServiceInviteDomain = {
  email: string
  firstName?: string
  lastName?: string
  roleId: string
  soignantIds?: string[]
}

// `accessLink` a `null` quand le compte etait deja rattache a l'etablissement : il a son mot de
// passe, il n'y a aucun lien a transmettre. Rien d'autre n'est rendu — voir `inviteToService`.
export type ServiceInviteResult = { accessLink: { token: string } | null }

export interface MembershipDomainInterface {
  findServiceMembers: () => Promise<ServiceMemberRowDomain[]>
  findTaskMembers: () => Promise<ServiceMemberRowDomain[]>
  setServiceSoignants: (
    serviceMembershipId: string,
    soignantIds: string[],
  ) => Promise<ServiceMemberRowDomain>
  inviteToService: (params: ServiceInviteDomain) => Promise<ServiceInviteResult>
  // Les soignants que le membre connecte incarne dans le service courant. 404 sans affectation.
  setOwnServiceSoignants: (
    soignantIds: string[],
  ) => Promise<ServiceMemberRowDomain>
  // Leve `Boom.conflict` sur sa propre affectation : un coordinateur ne se retrograde pas, et ne
  // se retire pas de son service.
  setServiceMemberRole: (
    serviceMembershipId: string,
    roleId: string,
  ) => Promise<ServiceMemberRowDomain>
  removeServiceMember: (serviceMembershipId: string) => Promise<void>
  findAll: () => Promise<MembershipRowDomain[]>
  update: (
    id: string,
    params: MembershipUpdateDomain,
  ) => Promise<MembershipRowDomain>
  remove: (id: string) => Promise<void>
  setDeactivated: (
    id: string,
    deactivated: boolean,
  ) => Promise<MembershipRowDomain>
  // Compte, rattachement et lien dans une transaction. `Boom.conflict` sans rien écrire si le compte est
  // déjà membre ou désactivé (le lien ne pourrait pas être consommé).
  createAccount: (
    params: MembershipCreateAccountDomain,
  ) => Promise<MembershipCreateAccountResult>
  // `id` est un `membershipId` filtré sur l'établissement, jamais un `userId` client : le lien réinitialise
  // un `User` global. `Boom.conflict` si le compte est rattaché ailleurs ou désactivé.
  reissueAccessLink: (id: string) => Promise<{ token: string }>
  resendServiceMemberAccess: (serviceMembershipId: string) => Promise<void>
}
