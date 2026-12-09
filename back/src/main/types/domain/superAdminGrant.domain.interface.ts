import type {
  EstablishmentGrantRow,
  SuperAdminGrantEntityRepo,
} from '../infra/orm/repositories/accessGrant.repository.interface'

// `userId` est toujours l'appelant, jamais le corps : un accès qu'on s'accorde, pas un octroi sur un tiers.
export type GrantInput = {
  userId: string
  establishmentId: string
  reason: string
  // Heures, bornées par le schéma HTTP (`superAdminGrant.schema.ts`) à `]0, 24]` — un défaut
  // manquant ici serait une seconde source de vérité pour la même règle. `undefined` retombe sur
  // `DEFAULT_GRANT_DURATION_HOURS` (domain/superAdminGrant.domain.ts), quatre heures.
  durationHours?: number
}

export interface SuperAdminGrantDomainInterface {
  // Lève `Boom.notFound` si `establishmentId` ne désigne aucun établissement (`Establishment`
  // est global, cette route n'a aucun tenant ambiant pour le garantir autrement).
  grant: (input: GrantInput) => Promise<SuperAdminGrantEntityRepo>
  // Seul le titulaire révoque. Même 404 pour un id inconnu ou un autre titulaire. Idempotent, garde la première date.
  revoke: (id: string, callerId: string) => Promise<void>
  // Sans `establishmentId` en argument : lu depuis le tenant déjà résolu, jamais depuis l'URL brute.
  forEstablishment: () => Promise<EstablishmentGrantRow[]>
}
