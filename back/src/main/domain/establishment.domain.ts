import Boom from '@hapi/boom'

import type { IocContainer } from '../types/application/ioc'
import type { AccessLinkDomainInterface } from '../types/domain/accessLink.domain.interface'
import type {
  CreateEstablishmentInput,
  CreateEstablishmentResult,
  EstablishmentDomainInterface,
} from '../types/domain/establishment.domain.interface'
import type { PostgresORMInterface } from '../types/infra/orm/client'
import type { PlatformAccessLogPage } from '../types/infra/orm/repositories/activityLog.repository.interface'
import type {
  EstablishmentDetail,
  EstablishmentListRow,
  EstablishmentRepositoryInterface,
} from '../types/infra/orm/repositories/establishment.repository.interface'
import type { UserRepositoryInterface } from '../types/infra/orm/repositories/user.repository.interface'
import type { TenantContextInterface } from '../types/utils/tenant-context'
import { randomToken } from '../utils/hash'
import { choosePrincipalAdmin } from '../utils/principal-admin'

// Mot de passe jeté : le compte ne sert qu'après consommation du lien.
const PLACEHOLDER_PASSWORD_BYTES = 32

// Générique : ne dit ni depuis quand ni combien d'établissements.
const DEACTIVATED_ACCOUNT =
  'This account is deactivated and cannot be attached as an administrator'

const PRINCIPAL_ADMIN_NOT_ELIGIBLE =
  'The principal administrator must be an active administrator of the establishment'

class EstablishmentDomain implements EstablishmentDomainInterface {
  private readonly establishmentRepository: EstablishmentRepositoryInterface
  private readonly userRepository: UserRepositoryInterface
  private readonly accessLinkDomain: AccessLinkDomainInterface
  private readonly tenantContext: TenantContextInterface
  private readonly postgresOrm: PostgresORMInterface

  constructor({
    establishmentRepository,
    userRepository,
    accessLinkDomain,
    tenantContext,
    postgresOrm,
  }: IocContainer) {
    this.establishmentRepository = establishmentRepository
    this.userRepository = userRepository
    this.accessLinkDomain = accessLinkDomain
    this.tenantContext = tenantContext
    this.postgresOrm = postgresOrm
  }

  async createWithFirstAdmin(
    { name, email, firstName, lastName }: CreateEstablishmentInput,
    issuedBy: string,
  ): Promise<CreateEstablishmentResult> {
    // Lecture puis création, jamais d'upsert. Le temps de réponse trahit l'existence du compte (hachage
    // seulement pour un compte neuf) : divulgation assumée, la route est réservée aux super-admins qui
    // ont déjà la recherche de comptes.
    const existing = await this.userRepository
      .findByEmail(email)
      .catch(() => null)

    // Un compte désactivé ne pourrait jamais consommer le lien. Le 409 révèle l'état du compte, assumé
    // pour la même raison que le canal temporel.
    if (existing && existing.deactivatedAt !== null) {
      throw Boom.conflict(DEACTIVATED_ACCOUNT)
    }

    // Établissement, compte, rattachement et lien dans une seule transaction sous superadmin : aucun
    // orphelin si une étape échoue. `await` à chaque étape (Prisma paresseux).
    const { establishment, accessLink } =
      await this.tenantContext.runAsSuperAdmin(async () => {
        return await this.postgresOrm.executeWithTransactionClient(
          async (tx) => {
            const establishment = await this.establishmentRepository.create(
              name,
              tx,
            )

            const admin =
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

            await this.establishmentRepository.attachAdmin(
              establishment.id,
              admin.id,
              tx,
            )

            // Émis que le compte soit neuf ou réutilisé : c'est son moyen d'entrer dans ce nouvel établissement.
            const accessLink = await this.accessLinkDomain.issue(
              admin.id,
              issuedBy,
              tx,
            )

            return { establishment, accessLink }
          },
        )
      })

    this.accessLinkDomain.sendInvitation({
      email,
      token: accessLink.token,
      establishmentName: establishment.name,
    })
    return { establishment, accessLink }
  }

  rename(id: string, name: string) {
    return this.establishmentRepository.rename(id, name)
  }

  // Seul un ADMIN actif de l'établissement peut être désigné : sinon la désignation serait ignorée
  // à la lecture (voir `choosePrincipalAdmin`) sans que le super-admin le sache.
  async setPrincipalAdmin(id: string, userId: string) {
    await this.establishmentRepository.findByIdOrThrow(id)
    const members = await this.establishmentRepository.membersFor(id)
    const member = members.find((candidate) => candidate.id === userId)
    if (member?.role !== 'ADMIN' || member.deactivatedAt !== null) {
      throw Boom.badRequest(PRINCIPAL_ADMIN_NOT_ELIGIBLE)
    }
    return this.establishmentRepository.setPrincipalAdmin(id, userId)
  }

  // Les membres perdent l'accès (`effectiveMemberships` écarte un établissement désactivé), rien n'est effacé.
  setDeactivated(id: string, deactivated: boolean) {
    return this.establishmentRepository.setDeactivated(id, deactivated)
  }

  async list(): Promise<EstablishmentListRow[]> {
    const establishments = await this.establishmentRepository.findAll()
    return Promise.all(
      establishments.map(async (establishment) => {
        const counters = await this.establishmentRepository.countersFor(
          establishment.id,
          establishment.principalAdminId,
        )
        return { ...establishment, ...counters }
      }),
    )
  }

  // Détail d'un établissement pour le diagnostic. Compteurs dérivés des listes déjà lues plutôt que de
  // rappeler `countersFor` ; `patientCount` reste une lecture à part. Le journal a sa route paginée,
  // seule la dernière activité en est tirée.
  async getById(id: string): Promise<EstablishmentDetail> {
    const establishment = await this.establishmentRepository.findByIdOrThrow(id)
    const [services, members, derniereActivite, patientCount] =
      await Promise.all([
        this.establishmentRepository.servicesFor(establishment.id),
        this.establishmentRepository.membersFor(establishment.id),
        this.establishmentRepository.activityLogFor(establishment.id, {
          page: 1,
          pageSize: 1,
        }),
        this.establishmentRepository.patientCountFor(establishment.id),
      ])

    const serviceCount = services.filter(
      (service) => service.deactivatedAt === null,
    ).length
    const accountCount = members.filter(
      (member) => member.deactivatedAt === null,
    ).length
    // Même règle que `countersFor` : `members` est déjà trié par [createdAt, userId].
    const principalAdmin = choosePrincipalAdmin(
      members,
      establishment.principalAdminId,
    )
    // Tri décroissant : la tête de la première page est la dernière activité.
    const lastActivityAt = derniereActivite.data[0]?.createdAt ?? null

    return {
      ...establishment,
      serviceCount,
      accountCount,
      patientCount,
      principalAdmin,
      lastActivityAt,
      services,
      members,
    }
  }

  // Pas de `findByIdOrThrow` : l'écran a déjà chargé l'établissement, un id inconnu rend une page vide.
  activityLogFor(
    id: string,
    params: { page: number; pageSize: number },
  ): Promise<PlatformAccessLogPage> {
    return this.establishmentRepository.activityLogFor(id, params)
  }
}

export { EstablishmentDomain }
