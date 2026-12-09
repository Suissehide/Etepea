import type { EstablishmentRole } from '../../../generated/enums'
import type { ServicePermission } from '../../utils/permissions'

// Octroi non révoqué, enrichi de l'établissement et de ses services actifs par deux lectures séparées
// (pas d'`include` depuis ce modèle global, voir tenant-guard.ts). La vivacité est tranchée par
// `effectiveMemberships` avec l'horloge reçue.
export type LiveGrant = {
  establishmentId: string
  establishmentName: string
  expiresAt: Date
  revokedAt: Date | null
  services: { id: string; name: string }[]
}

// Une appartenance réelle prime toujours sur un octroi ; `origine` permet à l'écran de le dire.
export type EffectiveMembership = {
  establishmentId: string
  role: EstablishmentRole
  services: EffectiveService[]
  origine: 'reelle' | 'octroi'
}

export type EffectiveService = {
  id: string
  roleId: string | null
  roleName: string
  permissions: readonly ServicePermission[]
}
