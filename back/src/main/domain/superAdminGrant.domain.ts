import Boom from '@hapi/boom'

import type { IocContainer } from '../types/application/ioc'
import type {
  GrantInput,
  SuperAdminGrantDomainInterface,
} from '../types/domain/superAdminGrant.domain.interface'
import type {
  AccessGrantRepositoryInterface,
  EstablishmentGrantRow,
  SuperAdminGrantEntityRepo,
} from '../types/infra/orm/repositories/accessGrant.repository.interface'
import type { EstablishmentRepositoryInterface } from '../types/infra/orm/repositories/establishment.repository.interface'

// Un second octroi actif sur le même établissement n'apporte rien : refusé, révoquer ou attendre.
const ACTIVE_GRANT_EXISTS =
  'An active grant already exists for this establishment — revoke it before requesting a new one'

// Un octroi sur un établissement désactivé ne donnerait aucun accès : refusé à l'écriture.
const ESTABLISHMENT_DEACTIVATED =
  'Cannot grant access to a deactivated establishment'

// Plafond de 24 h tenu par le schéma HTTP, qui refuse au lieu de tronquer.
const DEFAULT_GRANT_DURATION_HOURS = 4
const MS_PER_HOUR = 60 * 60 * 1000

class SuperAdminGrantDomain implements SuperAdminGrantDomainInterface {
  private readonly accessGrantRepository: AccessGrantRepositoryInterface
  private readonly establishmentRepository: EstablishmentRepositoryInterface

  constructor({
    accessGrantRepository,
    establishmentRepository,
  }: IocContainer) {
    this.accessGrantRepository = accessGrantRepository
    this.establishmentRepository = establishmentRepository
  }

  // Vérifié avant d'écrire : l'erreur de clé étrangère parlerait de suppression.
  async grant({
    userId,
    establishmentId,
    reason,
    durationHours,
  }: GrantInput): Promise<SuperAdminGrantEntityRepo> {
    const establishment =
      await this.establishmentRepository.findByIdOrThrow(establishmentId)
    if (establishment.deactivatedAt !== null) {
      throw Boom.conflict(ESTABLISHMENT_DEACTIVATED)
    }
    const now = new Date()
    // Deux requêtes concurrentes passent toutes deux ce contrôle : `/me` dédoublonne, mais la liste de
    // l'administrateur montre deux lignes. Pas d'index partiel possible sur une expiration ; assumé.
    const dejaVivant = await this.accessGrantRepository.hasLiveGrant(
      userId,
      establishmentId,
      now,
    )
    if (dejaVivant) {
      throw Boom.conflict(ACTIVE_GRANT_EXISTS)
    }
    const hours = durationHours ?? DEFAULT_GRANT_DURATION_HOURS
    const expiresAt = new Date(now.getTime() + hours * MS_PER_HOUR)
    return this.accessGrantRepository.create({
      userId,
      establishmentId,
      reason,
      expiresAt,
    })
  }

  revoke(id: string, callerId: string): Promise<void> {
    return this.accessGrantRepository.revoke(id, callerId, new Date())
  }

  forEstablishment(): Promise<EstablishmentGrantRow[]> {
    return this.accessGrantRepository.findForEstablishment()
  }
}

export { SuperAdminGrantDomain }
