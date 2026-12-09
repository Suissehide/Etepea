import type {
  EffectiveMembership,
  EffectiveService,
  LiveGrant,
} from '../types/domain/accessGrant.domain.interface'
import type { AccessGrantRepositoryInterface } from '../types/infra/orm/repositories/accessGrant.repository.interface'
import type { UserWithMemberships } from '../types/infra/orm/repositories/user.repository.interface'
import { ALL_SERVICE_PERMISSIONS, parsePermissions } from '../utils/permissions'

// ADMIN d'établissement et octroi : toutes les permissions, sans ligne de rôle.
const commeAdministrateur = (id: string): EffectiveService => ({
  id,
  roleId: null,
  roleName: 'Administrateur',
  permissions: ALL_SERVICE_PERMISSIONS,
})

// Jugé contre l'horloge reçue, ce qui rend l'expiration testable.
const estVivant = (grant: LiveGrant, now: Date): boolean =>
  grant.revokedAt === null && grant.expiresAt.getTime() > now.getTime()

// Un octroi confère ADMIN sur l'établissement et COORDINATEUR sur tous ses services actifs : le
// diagnostic a besoin de voir les membres et le service où se trouve le problème.
const commeOctroi = (grant: LiveGrant): EffectiveMembership => ({
  establishmentId: grant.establishmentId,
  role: 'ADMIN',
  // Repli pour les littéraux de test sans `services` ; le dépôt le fournit toujours.
  services: (grant.services ?? []).map((service) =>
    commeAdministrateur(service.id),
  ),
  origine: 'octroi',
})

// Défense contre deux octrois vivants sur le même établissement (aussi empêché à la création) :
// ils portent le même contenu utile, garder le premier est sans perte.
const dedoublonneParEtablissement = (grants: LiveGrant[]): LiveGrant[] => {
  const vus = new Set<string>()
  return grants.filter((grant) => {
    if (vus.has(grant.establishmentId)) {
      return false
    }
    vus.add(grant.establishmentId)
    return true
  })
}

// Appartenances réelles actives seulement (établissement ou service désactivé exclu).
const appartenancesReelles = (
  user: UserWithMemberships,
): EffectiveMembership[] =>
  user.establishmentMemberships
    .filter((membership) => membership.establishment.deactivatedAt === null)
    .map((membership) => ({
      establishmentId: membership.establishmentId,
      role: membership.role,
      // Le chef d'établissement (`ADMIN`) est COORDINATEUR sur TOUS les services actifs, affecté
      // ou non — comme sous un octroi. Les autres ne voient que leurs affectations.
      services:
        membership.role === 'ADMIN'
          ? membership.establishment.services
              .filter((service) => service.deactivatedAt === null)
              .map((service) => commeAdministrateur(service.id))
          : membership.serviceMemberships
              .filter(
                (serviceMembership) =>
                  serviceMembership.service.deactivatedAt === null,
              )
              .map(({ serviceId, roleDef }) => ({
                id: serviceId,
                roleId: roleDef.id,
                roleName: roleDef.name,
                permissions: parsePermissions(roleDef.permissions),
              })),
      origine: 'reelle' as const,
    }))

// Source unique des appartenances, pour `/me` comme pour la résolution de tenant
// (effectiveMemberships-seul-appelant.test.ts) : deux calculs finiraient par diverger.
// - Un octroi ne confère rien si son titulaire n'est plus super-admin, jugé à chaque requête.
// - Une appartenance réelle, même désactivée, prime sur un octroi au même établissement : sinon un
//   membre d'un établissement désactivé ressusciterait un rôle ADMIN par l'octroi.
// - Les établissements désactivés sont filtrés en amont par `AccessGrantRepository.findForUser`.
export const effectiveMemberships = (
  user: UserWithMemberships,
  grants: LiveGrant[],
  now: Date,
): EffectiveMembership[] => {
  const reelles = appartenancesReelles(user)
  const etablissementsAvecAppartenance = new Set(
    user.establishmentMemberships.map(
      (membership) => membership.establishmentId,
    ),
  )
  const octrois = user.isSuperAdmin
    ? dedoublonneParEtablissement(
        grants.filter(
          (grant) =>
            estVivant(grant, now) &&
            !etablissementsAvecAppartenance.has(grant.establishmentId),
        ),
      ).map(commeOctroi)
    : []
  return [...reelles, ...octrois]
}

// Seul appelant de `findForUser`. Ne prend qu'un `userId` : le drapeau `isSuperAdmin` est relu en
// base par le dépôt, jamais accepté d'un appelant. Coût : une lecture sur clé primaire par requête.
export const liveGrantsForUser = (
  userId: string,
  accessGrantRepository: AccessGrantRepositoryInterface,
): Promise<LiveGrant[]> => accessGrantRepository.findForUser(userId)
