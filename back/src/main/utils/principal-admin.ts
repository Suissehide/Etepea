import type { EstablishmentRole } from '../../generated/enums'
import type { PrincipalAdmin } from '../types/infra/orm/repositories/establishment.repository.interface'

export type PrincipalAdminCandidate = {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  role: EstablishmentRole
  deactivatedAt: Date | null
}

// Administrateur principal d'un établissement : celui que le super-admin a désigné s'il est encore
// ADMIN actif, sinon le premier ADMIN actif. `candidates` arrive déjà trié par [createdAt, userId],
// ce qui rend le repli déterministe. `null` s'il n'y a plus aucun ADMIN actif.
export const choosePrincipalAdmin = (
  candidates: PrincipalAdminCandidate[],
  principalAdminId: string | null,
): PrincipalAdmin => {
  const admins = candidates.filter(
    (candidate) =>
      candidate.role === 'ADMIN' && candidate.deactivatedAt === null,
  )
  const chosen =
    admins.find((admin) => admin.id === principalAdminId) ?? admins[0]
  return chosen
    ? {
        id: chosen.id,
        email: chosen.email,
        firstName: chosen.firstName,
        lastName: chosen.lastName,
      }
    : null
}
