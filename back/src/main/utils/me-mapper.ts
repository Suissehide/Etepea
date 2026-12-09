import type { EstablishmentRole } from '../../generated/enums'
import { effectiveMemberships } from '../domain/accessGrant.domain'
import type {
  EffectiveService,
  LiveGrant,
} from '../types/domain/accessGrant.domain.interface'
import type { UserWithMemberships } from '../types/infra/orm/repositories/user.repository.interface'

export type MeResponse = {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  isSuperAdmin: boolean
  establishments: {
    id: string
    name: string
    role: EstablishmentRole
    services: {
      id: string
      name: string
      roleId: string | null
      roleName: string
      permissions: string[]
      soignantId: string | null
      // Vraie affectation ; faux pour le coordinateur implicite (chef d'etablissement) ou un octroi.
      affecte: boolean
    }[]
    // Distingue un établissement où l'utilisateur est membre d'un établissement ouvert par un octroi.
    origine: 'reelle' | 'octroi'
  }[]
}

const roleFields = (service: EffectiveService) => ({
  roleId: service.roleId,
  roleName: service.roleName,
  permissions: [...service.permissions],
})

// Appartenances effectives et actives. `effectiveMemberships` est aussi la source de la résolution de tenant,
// pour que `/me` n'en diverge jamais. `grants` sans défaut, à dessein : un oubli des octrois doit casser à la compilation.
export const toMeResponse = (
  user: UserWithMemberships,
  grants: LiveGrant[],
  now: Date = new Date(),
): MeResponse => {
  const effectives = effectiveMemberships(user, grants, now)
  const membershipByEstablishment = new Map(
    user.establishmentMemberships.map((m) => [m.establishmentId, m]),
  )
  const grantByEstablishment = new Map(
    grants.map((g) => [g.establishmentId, g]),
  )

  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    isSuperAdmin: user.isSuperAdmin,
    establishments: effectives.map((effective) => {
      if (effective.origine === 'reelle') {
        // Garanti présent : `effectiveMemberships` ne construit une entrée 'reelle' qu'à partir
        // de `user.establishmentMemberships`, jamais d'ailleurs.
        const membership = membershipByEstablishment.get(
          effective.establishmentId,
        )
        // Noms lus sur les services de l'établissement : un ADMIN y accède sans y être affecté.
        const serviceNameById = new Map(
          (membership?.establishment.services ?? []).map((s) => [s.id, s.name]),
        )
        const soignantByService = new Map(
          (membership?.serviceMemberships ?? []).map((sm) => [
            sm.serviceId,
            sm.soignantId,
          ]),
        )
        return {
          id: effective.establishmentId,
          name: membership?.establishment.name ?? '',
          role: effective.role,
          services: effective.services.map((service) => ({
            id: service.id,
            name: serviceNameById.get(service.id) ?? '',
            ...roleFields(service),
            soignantId: soignantByService.get(service.id) ?? null,
            affecte: soignantByService.has(service.id),
          })),
          origine: effective.origine,
        }
      }
      // origine === 'octroi' : les noms viennent du grant correspondant, jamais de
      // `user.establishmentMemberships` (l'utilisateur n'y appartient pas réellement).
      const grant = grantByEstablishment.get(effective.establishmentId)
      const serviceNameById = new Map(
        (grant?.services ?? []).map((s) => [s.id, s.name]),
      )
      return {
        id: effective.establishmentId,
        name: grant?.establishmentName ?? '',
        role: effective.role,
        services: effective.services.map((service) => ({
          id: service.id,
          name: serviceNameById.get(service.id) ?? '',
          ...roleFields(service),
          // Un octroi ne rattache jamais a un soignant.
          soignantId: null,
          affecte: false,
        })),
        origine: effective.origine,
      }
    }),
  }
}
