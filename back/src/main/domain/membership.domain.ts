import Boom from '@hapi/boom'

import type { EstablishmentRole } from '../../generated/enums'
import { memberAddedMail } from '../infra/mail/templates'
import type { IocContainer } from '../types/application/ioc'
import type { AccessLinkDomainInterface } from '../types/domain/accessLink.domain.interface'
import type {
  MembershipCreateAccountDomain,
  MembershipCreateAccountResult,
  MembershipDomainInterface,
  MembershipRowDomain,
  MembershipUpdateDomain,
  ServiceInviteDomain,
  ServiceInviteResult,
  ServiceMemberRowDomain,
} from '../types/domain/membership.domain.interface'
import type { MailerInterface } from '../types/infra/mail/mailer.interface'
import type { PostgresORMInterface } from '../types/infra/orm/client'
import type { EstablishmentRepositoryInterface } from '../types/infra/orm/repositories/establishment.repository.interface'
import type {
  MembershipRepositoryInterface,
  ServiceAssignment,
} from '../types/infra/orm/repositories/membership.repository.interface'
import type { ServiceRoleRepositoryInterface } from '../types/infra/orm/repositories/serviceRole.repository.interface'
import type { SoignantRepositoryInterface } from '../types/infra/orm/repositories/soignant.repository.interface'
import type { UserRepositoryInterface } from '../types/infra/orm/repositories/user.repository.interface'
import type { TenantContextInterface } from '../types/utils/tenant-context'
import type { AppEventBus } from '../utils/app-event-bus'
import { frontUrlFor } from '../utils/front-url'
import { hashPassword, randomToken } from '../utils/hash'

// Refus opaque (super-admin, ou désactivé en poste ailleurs) : cache le motif, pas l'existence.
const UNADDABLE_EMAIL = 'This e-mail address cannot be added as a member'

// Lu tel quel par `soignant/src/api/members.api.ts` pour afficher le texte français.
const SELF_DEMOTION = 'Cannot remove your own administrator role'

// Mot de passe jeté : le compte ne sert qu'après consommation du lien.
const PLACEHOLDER_PASSWORD_BYTES = 32

// Générique : ne dit ni depuis quand ni combien d'établissements.
const DEACTIVATED_ACCOUNT =
  'This account is deactivated and cannot be added as a member'

// Ne divulgue rien : `GET /members` montre déjà cette adresse.
const ALREADY_MEMBER = 'This account is already a member of this establishment'

// Même motif que la réémission (`User` est global), messages distincts pour les tests.
const MULTI_ESTABLISHMENT_ACTIVATION =
  'This account belongs to several establishments; its activation cannot be changed from here'
const MULTI_ESTABLISHMENT_LINK =
  'This account belongs to several establishments; its access link cannot be reissued from here'

const DEACTIVATED_LINK =
  'This account is deactivated; its access link cannot be reissued'

// L'appelant est coordinateur de ce service : `GET /membres` lui montre deja cette adresse, le
// refus ne lui apprend rien.
const ALREADY_SERVICE_MEMBER =
  'This account is already a member of this service'

const UNKNOWN_ROLE = 'Rôle inconnu dans ce service'

const SELF_SERVICE_ACTION = 'Cannot apply this action to your own account'

const ROLE_NOT_GRANTABLE = "Ce rôle donne des droits que vous n'avez pas"
const SUPER_ADMIN_ACTIVATION =
  'This account cannot be activated or deactivated from an establishment'

class MembershipDomain implements MembershipDomainInterface {
  private readonly membershipRepository: MembershipRepositoryInterface
  private readonly userRepository: UserRepositoryInterface
  private readonly tenantContext: TenantContextInterface
  private readonly appEventBus: AppEventBus
  private readonly accessLinkDomain: AccessLinkDomainInterface
  private readonly postgresOrm: PostgresORMInterface
  private readonly soignantRepository: SoignantRepositoryInterface
  private readonly serviceRoleRepository: ServiceRoleRepositoryInterface
  private readonly establishmentRepository: EstablishmentRepositoryInterface
  private readonly mailer: MailerInterface
  private readonly config: IocContainer['config']

  constructor({
    membershipRepository,
    soignantRepository,
    serviceRoleRepository,
    establishmentRepository,
    userRepository,
    tenantContext,
    appEventBus,
    accessLinkDomain,
    postgresOrm,
    mailer,
    config,
  }: IocContainer) {
    this.membershipRepository = membershipRepository
    this.userRepository = userRepository
    this.tenantContext = tenantContext
    this.appEventBus = appEventBus
    this.accessLinkDomain = accessLinkDomain
    this.postgresOrm = postgresOrm
    this.soignantRepository = soignantRepository
    this.serviceRoleRepository = serviceRoleRepository
    this.establishmentRepository = establishmentRepository
    this.mailer = mailer
    this.config = config
  }

  private get frontUrl(): string {
    return frontUrlFor(this.config, this.tenantContext.requestOrigin())
  }

  private async establishmentName(): Promise<string> {
    const { establishmentId } = this.tenantContext.establishmentScope()
    const establishment =
      await this.establishmentRepository.findByIdOrThrow(establishmentId)
    return establishment.name
  }

  private async sendInvitation(
    email: string,
    token: string,
    soignantName?: string,
  ): Promise<void> {
    this.accessLinkDomain.sendInvitation({
      email,
      token,
      establishmentName: await this.establishmentName(),
      soignantName,
    })
  }

  // Membres du service courant et soignants que chacun y incarne.
  findServiceMembers(): Promise<ServiceMemberRowDomain[]> {
    return this.membershipRepository.findServiceMembers()
  }

  // Les membres du service dont le rôle porte `tasks:read` (mentions de tâches).
  findTaskMembers(): Promise<ServiceMemberRowDomain[]> {
    return this.membershipRepository.findTaskMembers()
  }

  // Lus par un depot borne au service courant : un soignant d'un autre service (ou d'un autre
  // etablissement) rend 404, jamais un rattachement.
  private async soignantsDuServiceCourant(soignantIds: string[]) {
    const ids = [...new Set(soignantIds)]
    return {
      ids,
      soignants: await Promise.all(
        ids.map((id) => this.soignantRepository.findByID(id)),
      ),
    }
  }

  async setServiceSoignants(
    serviceMembershipId: string,
    soignantIds: string[],
  ): Promise<ServiceMemberRowDomain> {
    const { ids } = await this.soignantsDuServiceCourant(soignantIds)
    const updated = await this.membershipRepository.setServiceSoignants(
      serviceMembershipId,
      ids,
    )
    if (!updated) {
      throw Boom.notFound('Service member not found')
    }
    this.emit('member.updated', updated.establishmentMembershipId)
    return updated
  }

  async setOwnServiceSoignants(
    soignantIds: string[],
  ): Promise<ServiceMemberRowDomain> {
    const membership = await this.membershipRepository.findByUserID(
      this.currentUserId(),
    )
    const affectation = membership
      ? await this.membershipRepository.findServiceMemberByMembership(
          membership.id,
        )
      : null
    if (!affectation) {
      throw Boom.notFound('Service member not found')
    }
    return this.setServiceSoignants(affectation.id, soignantIds)
  }

  // Équipe du service courant, gérée par son coordinateur. L'invitation ne rend que `accessLink`,
  // jamais l'identité du compte (nom stocké et cuid seraient des oracles d'existence) ; `null` dit
  // « déjà rattaché, il a son mot de passe ».
  async inviteToService({
    email,
    firstName,
    lastName,
    roleId,
    soignantIds = [],
  }: ServiceInviteDomain): Promise<ServiceInviteResult> {
    const { serviceId } = this.tenantContext.scope()
    const { ids, soignants } = await this.soignantsDuServiceCourant(soignantIds)
    const services = [{ serviceId, roleId, soignantIds: ids }]
    const soignantName =
      soignants.length > 0
        ? new Intl.ListFormat('fr').format(soignants.map((s) => s.name))
        : undefined
    await this.assertReferences(services)
    await this.assertGrantable(roleId)

    const user = await this.userRepository.findByEmail(email).catch(() => null)
    const membership = user
      ? await this.membershipRepository.findByUserID(user.id)
      : null

    if (membership) {
      if (
        await this.membershipRepository.findServiceMemberByMembership(
          membership.id,
        )
      ) {
        throw Boom.conflict(ALREADY_SERVICE_MEMBER)
      }
      if (membership.user.deactivatedAt !== null) {
        throw Boom.conflict(DEACTIVATED_ACCOUNT)
      }
      await this.membershipRepository.addServiceMember(
        membership.id,
        roleId,
        ids,
      )
      this.emit('serviceMember.added', membership.id)
      await this.notifyExistingAccount(membership.user, soignantName)
      return { accessLink: null }
    }

    // `createAccountCore` porte toutes les gardes de jeton. Toujours `MEMBER` : un coordinateur n'accorde pas l'établissement.
    const { member, accessLink } = await this.createAccountCore(
      { email, firstName, lastName, role: 'MEMBER', services },
      soignantName,
    )
    this.emit(
      accessLink ? 'serviceMember.accountCreated' : 'serviceMember.added',
      member.id,
    )
    return { accessLink }
  }

  // Un coordinateur ne se retire ni ne se rétrograde lui-même.
  // ponytail: pas de garde « dernier coordinateur », le chef d'établissement en est un implicite ;
  // à rouvrir si ce coordinateur implicite disparaît.
  private async assertOtherServiceMember(
    serviceMembershipId: string,
  ): Promise<ServiceMemberRowDomain> {
    const affectation =
      await this.membershipRepository.findServiceMemberByID(serviceMembershipId)
    if (!affectation) {
      throw Boom.notFound('Service member not found')
    }
    if (affectation.establishmentMembership.user.id === this.currentUserId()) {
      throw Boom.conflict(SELF_SERVICE_ACTION)
    }
    return affectation
  }

  async setServiceMemberRole(
    serviceMembershipId: string,
    roleId: string,
  ): Promise<ServiceMemberRowDomain> {
    const affectation = await this.assertOtherServiceMember(serviceMembershipId)
    if (affectation.role.id !== roleId) {
      await this.assertRole(this.tenantContext.scope().serviceId, roleId)
      await this.assertGrantable(roleId)
    }
    const updated = await this.membershipRepository.setServiceRole(
      serviceMembershipId,
      roleId,
    )
    if (!updated) {
      throw Boom.notFound('Service member not found')
    }
    this.emit('serviceMember.updated', affectation.establishmentMembershipId)
    return updated
  }

  // Retire l'AFFECTATION, jamais le compte ni son rattachement d'etablissement : le membre garde
  // ses autres services.
  async removeServiceMember(serviceMembershipId: string): Promise<void> {
    const affectation = await this.assertOtherServiceMember(serviceMembershipId)
    await this.membershipRepository.deleteServiceMember(serviceMembershipId)
    this.emit('serviceMember.removed', affectation.establishmentMembershipId)
  }

  findAll(): Promise<MembershipRowDomain[]> {
    return this.membershipRepository.findAll()
  }

  // Services venus du client vérifiés dans l'établissement courant avant toute écriture.
  // `held` : affectations déjà en base ; renvoyer le rôle déjà tenu n'est pas l'attribuer.
  private async assertReferences(
    services: ServiceAssignment[] | undefined,
    held: { serviceId: string; roleId: string }[] = [],
  ): Promise<void> {
    for (const service of services ?? []) {
      if (!(await this.membershipRepository.serviceExists(service.serviceId))) {
        throw Boom.notFound(`Service ${service.serviceId} not found`)
      }
      const dejaTenu = held.some(
        (h) => h.serviceId === service.serviceId && h.roleId === service.roleId,
      )
      if (!dejaTenu) {
        await this.assertRole(service.serviceId, service.roleId)
      }
      if (
        service.soignantIds?.length &&
        !(await this.membershipRepository.soignantsDuService(
          service.soignantIds,
          service.serviceId,
        ))
      ) {
        throw Boom.notFound('Soignant not found')
      }
    }
  }

  // Depuis un service, on n'attribue qu'un rôle inclus dans ses propres droits.
  private async assertGrantable(roleId: string): Promise<void> {
    const { servicePermissions } = this.tenantContext.currentService()
    const role = await this.serviceRoleRepository.findByID(roleId)
    if (
      !role.permissions.every((p) =>
        (servicePermissions as readonly string[]).includes(p),
      )
    ) {
      throw Boom.forbidden(ROLE_NOT_GRANTABLE)
    }
  }

  private async assertRole(serviceId: string, roleId: string): Promise<void> {
    if (
      !(await this.serviceRoleRepository.findActiveInService(roleId, serviceId))
    ) {
      throw Boom.badRequest(UNKNOWN_ROLE)
    }
  }

  // Au moins un administrateur actif ; un compte désactivé ne compte pas.
  private async assertNotLastAdmin(
    membership: MembershipRowDomain,
  ): Promise<void> {
    if (membership.role !== 'ADMIN' || membership.user.deactivatedAt !== null) {
      return
    }
    if ((await this.membershipRepository.countAdmins()) <= 1) {
      throw Boom.conflict('Cannot remove the last administrator')
    }
  }

  private isSelf(membership: MembershipRowDomain): boolean {
    return membership.userId === this.currentUserId()
  }

  // Un administrateur ne peut ni se retirer ni se désactiver lui-même.
  private assertNotSelf(membership: MembershipRowDomain): void {
    if (this.isSelf(membership)) {
      throw Boom.conflict('Cannot apply this action to your own account')
    }
  }

  // On ne réduit jamais seul ses propres droits.
  private assertNotSelfDemotion(
    membership: MembershipRowDomain,
    role: EstablishmentRole | undefined,
  ): void {
    if (role === 'MEMBER' && this.isSelf(membership)) {
      throw Boom.conflict(SELF_DEMOTION)
    }
  }

  // `User.deactivatedAt` est global : l'écrire depuis un établissement couperait aussi les autres.
  // Refusé dans les deux sens pour un compte rattaché ailleurs.
  private async assertRattachementUnique(
    userId: string,
    message: string,
  ): Promise<void> {
    if (await this.membershipRepository.estRattacheAilleurs(userId)) {
      throw Boom.conflict(message)
    }
  }

  // Un admin d'établissement ne (dés)active pas un super-admin : ce qui se décide au niveau plateforme
  // ne se défait pas depuis un établissement.
  private assertNotSuperAdmin(user: { isSuperAdmin: boolean }): void {
    if (user.isSuperAdmin) {
      throw Boom.conflict(SUPER_ADMIN_ACTIVATION)
    }
  }

  // Garde du jeton, avant chaque `issue()` (access-link-issue-sites.test.ts le vérifie). Un lien
  // réinitialise le mot de passe du `User` global, donc donne accès à tout le compte. Deux refus :
  // 1. jamais un super-admin, par un message opaque pour ne pas en faire un détecteur ;
  // 2. aucun rattachement ailleurs que l'établissement courant.
  // Recours : « mot de passe oublié » ou `UserDomain.reissueAccessLink` côté super-admin.
  private async assertIssuableToken(
    userId: string,
    refusRattachementAilleurs: () => Error,
  ): Promise<void> {
    // `findIdentity` (ligne `User` seule) plutôt que l'arbre de toutes les appartenances.
    const user = await this.userRepository.findIdentity(userId)
    if (user.isSuperAdmin) {
      throw Boom.badRequest(UNADDABLE_EMAIL)
    }
    if (await this.membershipRepository.estRattacheAilleurs(userId)) {
      throw refusRattachementAilleurs()
    }
  }

  // Jamais connecté = mot de passe jamais choisi. Mêmes exclusions que `assertIssuableToken`.
  private async neverActivated(user: {
    id: string
    lastLoginAt: Date | null
  }): Promise<boolean> {
    if (user.lastLoginAt !== null) {
      return false
    }
    try {
      await this.assertIssuableToken(user.id, () => Boom.badRequest())
      return true
    } catch {
      return false
    }
  }

  // Compte déjà rattaché ici : invitation s'il n'a jamais été activé, sinon lien de l'application.
  // Le jeton part par e-mail seulement : l'appelant (un coordinateur) n'a pas forcément autorité
  // sur tout ce que ce compte atteint dans l'établissement.
  private async notifyExistingAccount(
    user: { id: string; email: string; lastLoginAt: Date | null },
    soignantName?: string,
  ): Promise<void> {
    if (await this.neverActivated(user)) {
      const { token } = await this.accessLinkDomain.issue(
        user.id,
        this.currentUserId(),
      )
      await this.sendInvitation(user.email, token, soignantName)
      return
    }
    await this.sendAppLink(user.email)
  }

  private async sendAppLink(email: string): Promise<void> {
    this.mailer.send(
      'member-added',
      memberAddedMail({
        to: email,
        link: `${this.frontUrl}/auth`,
        establishmentName: await this.establishmentName(),
      }),
    )
  }

  private currentUserId(): string {
    return this.tenantContext.current().userId
  }

  private emit(
    event:
      | 'member.added'
      | 'member.updated'
      | 'member.removed'
      | 'member.deactivated'
      | 'member.reactivated'
      | 'member.accountCreated'
      | 'member.accessLinkReissued'
      | 'serviceMember.added'
      | 'serviceMember.accountCreated'
      | 'serviceMember.updated'
      | 'serviceMember.removed',
    membershipId: string,
    detail?: string,
  ): void {
    this.appEventBus.emit(event, {
      userID: this.currentUserId(),
      membershipId,
      detail,
    })
  }

  async update(
    id: string,
    params: MembershipUpdateDomain,
  ): Promise<MembershipRowDomain> {
    const membership = await this.membershipRepository.findByID(id)
    if (params.role === 'MEMBER') {
      await this.assertNotLastAdmin(membership)
    }
    this.assertNotSelfDemotion(membership, params.role)
    await this.assertReferences(params.services, membership.serviceMemberships)
    const updated = await this.membershipRepository.update(id, params)
    this.emit('member.updated', id)
    return updated
  }

  async remove(id: string): Promise<void> {
    const membership = await this.membershipRepository.findByID(id)
    this.assertNotSelf(membership)
    await this.assertNotLastAdmin(membership)
    await this.membershipRepository.delete(id)
    // Le rattachement n'existe plus quand le journal s'ecrit : le nom voyage avec l'evenement.
    const { firstName, lastName } = membership.user
    this.emit(
      'member.removed',
      id,
      [lastName, firstName].filter(Boolean).join(' ') || membership.user.email,
    )
  }

  // Égalise le temps de réponse entre compte neuf et compte réutilisé (49 ms contre 11 ms) : sans
  // cela le temps dit si l'adresse a déjà un compte, ici l'appelant n'est pas super-admin. Reste
  // l'écart d'un INSERT, de l'ordre de la milliseconde.
  private equalizeAccountCreationCost(): void {
    // Le coût est l'effet recherché : calcul synchrone, résultat jeté.
    hashPassword(randomToken(PLACEHOLDER_PASSWORD_BYTES))
  }

  // Cœur partagé par `createAccount` et `inviteToService` ; chacun émet son propre événement.
  private async createAccountCore(
    {
      email,
      firstName,
      lastName,
      role,
      services,
    }: MembershipCreateAccountDomain,
    soignantName?: string,
  ): Promise<MembershipCreateAccountResult> {
    // Lecture puis création, jamais `upsert` : un compte connu ne doit pas être écrasé.
    const existing = await this.userRepository
      .findByEmail(email)
      .catch(() => null)

    if (existing) {
      // D'abord le refus lisible et sans divulgation.
      if (await this.membershipRepository.findByUserID(existing.id)) {
        throw Boom.conflict(ALREADY_MEMBER)
      }
      // Déjà en poste ailleurs : rattaché sans jeton, la personne garde son mot de passe.
      if (await this.membershipRepository.estRattacheAilleurs(existing.id)) {
        return await this.attachExistingAccount(existing, role, services)
      }
      // Avant le refus « désactivé » : le refus opaque l'emporte sur le 409 qui dirait l'état.
      await this.assertIssuableToken(existing.id, () =>
        Boom.badRequest(UNADDABLE_EMAIL),
      )
      // Un compte désactivé ne pourra jamais consommer le lien. Le 409 dit « compte désactivé » :
      // divulgation assumée, un 201 qui ne crée rien serait pire.
      if (existing.deactivatedAt !== null) {
        throw Boom.conflict(DEACTIVATED_ACCOUNT)
      }
    }

    // Avant la transaction : un 404/400 ne doit rien avoir écrit.
    await this.assertReferences(services)

    if (existing) {
      // Hors transaction : brûler ~50 ms de CPU la garderait ouverte pour rien.
      this.equalizeAccountCreationCost()
    }

    // Compte, rattachement et lien dans une seule transaction : ni compte orphelin ni membre sans accès.
    const { membership, accessLink } =
      await this.postgresOrm.executeWithTransactionClient(async (tx) => {
        const account =
          existing ??
          (await this.userRepository.create(
            {
              email,
              password: randomToken(PLACEHOLDER_PASSWORD_BYTES),
              firstName,
              lastName,
            },
            tx,
          ))
        const membership = await this.membershipRepository.create(
          { userId: account.id, role, services },
          tx,
        )
        const accessLink = await this.accessLinkDomain.issue(
          account.id,
          this.currentUserId(),
          tx,
        )
        return { membership, accessLink }
      })

    // L'e-mail part d'ici pour les deux surfaces ; l'événement reste à l'appelant.
    await this.sendInvitation(
      membership.user.email,
      accessLink.token,
      soignantName,
    )
    return { member: membership, accessLink }
  }

  // Refus opaque : jamais un message qui dirait l'état d'un compte d'un autre établissement.
  private async attachExistingAccount(
    user: {
      id: string
      email: string
      isSuperAdmin: boolean
      deactivatedAt: Date | null
    },
    role: MembershipCreateAccountDomain['role'],
    services: ServiceAssignment[],
  ): Promise<MembershipCreateAccountResult> {
    if (user.isSuperAdmin || user.deactivatedAt !== null) {
      throw Boom.badRequest(UNADDABLE_EMAIL)
    }
    await this.assertReferences(services)
    const member = await this.membershipRepository.create({
      userId: user.id,
      role,
      services,
    })
    await this.sendAppLink(user.email)
    return { member, accessLink: null }
  }

  async createAccount(
    params: MembershipCreateAccountDomain,
  ): Promise<MembershipCreateAccountResult> {
    const result = await this.createAccountCore(params)
    this.emit(
      result.accessLink ? 'member.accountCreated' : 'member.added',
      result.member.id,
    )
    return result
  }

  // Le lien réinitialise le mot de passe global : refusé pour un compte rattaché ailleurs.
  // L'identité vient de `membership.userId`, chargé par clé composite `(id, establishmentId)`.
  async reissueAccessLink(id: string): Promise<{ token: string }> {
    const membership = await this.membershipRepository.findByID(id)
    // Même garde que `createAccount`, mais message propre : le compte est déjà visible ici.
    await this.assertIssuableToken(membership.userId, () =>
      Boom.conflict(MULTI_ESTABLISHMENT_LINK),
    )
    // Un lien pour un compte désactivé serait inutilisable, et invaliderait les liens actifs.
    if (membership.user.deactivatedAt !== null) {
      throw Boom.conflict(DEACTIVATED_LINK)
    }
    await this.accessLinkDomain.assertResendAllowed(membership.userId)
    const accessLink = await this.accessLinkDomain.issue(
      membership.userId,
      this.currentUserId(),
    )
    this.emit('member.accessLinkReissued', id)
    await this.sendInvitation(membership.user.email, accessLink.token)
    return accessLink
  }

  // Bouton « Renvoyer l'e-mail » de l'équipe du service : invitation si le compte n'a jamais été
  // activé, sinon un simple lien vers l'application.
  async resendServiceMemberAccess(serviceMembershipId: string): Promise<void> {
    const affectation =
      await this.membershipRepository.findServiceMemberByID(serviceMembershipId)
    if (!affectation) {
      throw Boom.notFound('Service member not found')
    }
    const id = affectation.establishmentMembershipId
    const { user } = await this.membershipRepository.findByID(id)
    if (user.lastLoginAt === null) {
      await this.reissueAccessLink(id)
      return
    }
    if (user.deactivatedAt !== null) {
      throw Boom.conflict(DEACTIVATED_LINK)
    }
    await this.sendAppLink(user.email)
  }

  async setDeactivated(
    id: string,
    deactivated: boolean,
  ): Promise<MembershipRowDomain> {
    const membership = await this.membershipRepository.findByID(id)
    const user = await this.userRepository.findIdentity(membership.userId)
    this.assertNotSuperAdmin(user)
    await this.assertRattachementUnique(
      membership.userId,
      MULTI_ESTABLISHMENT_ACTIVATION,
    )
    if (deactivated) {
      this.assertNotSelf(membership)
      await this.assertNotLastAdmin(membership)
    }
    await this.userRepository.setDeactivated(
      membership.userId,
      deactivated ? new Date() : null,
    )
    this.emit(deactivated ? 'member.deactivated' : 'member.reactivated', id)
    return await this.membershipRepository.findByID(id)
  }
}

export { MembershipDomain }
