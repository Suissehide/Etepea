import type { LiveGrant } from '../../../domain/accessGrant.domain.interface'

// Révoquer pose `revokedAt`, jamais de suppression : les octrois passés restent consultables.
export type SuperAdminGrantEntityRepo = {
  id: string
  userId: string
  establishmentId: string
  reason: string
  grantedAt: Date
  expiresAt: Date
  revokedAt: Date | null
}

export type CreateGrantRepo = {
  userId: string
  establishmentId: string
  reason: string
  expiresAt: Date
}

// Vue depuis l'établissement. L'auteur est toujours le titulaire. Nom visible : un collègue, pas un patient.
export type EstablishmentGrantRow = {
  id: string
  reason: string
  grantedAt: Date
  expiresAt: Date
  revokedAt: Date | null
  grantedBy: {
    id: string
    email: string
    firstName: string | null
    lastName: string | null
  }
}

export interface AccessGrantRepositoryInterface {
  // Octrois non révoqués du compte, enrichis de l'établissement et de ses services actifs ; la vivacité
  // est tranchée par `effectiveMemberships`.
  // Contrat 1 : exclure les établissements désactivés, rien au-dessus ne le rattrape
  // (tenant-resolution.test.ts).
  // Contrat 2 : relire soi-même `User.isSuperAdmin`, jamais l'accepter d'un appelant.
  findForUser: (userId: string) => Promise<LiveGrant[]>

  // Encadré par `runAsSuperAdmin` dans l'implémentation.
  create: (params: CreateGrantRepo) => Promise<SuperAdminGrantEntityRepo>

  // Vivant = non révoqué et non expiré : un octroi expiré ne doit pas bloquer un nouvel octroi.
  hasLiveGrant: (
    userId: string,
    establishmentId: string,
    now: Date,
  ) => Promise<boolean>

  // Pose `revokedAt`. Seul le titulaire révoque ; 404 sinon, comme pour un id inconnu. Révoquer un octroi
  // déjà révoqué garde la première date.
  revoke: (id: string, callerId: string, at: Date) => Promise<void>

  // Octrois en cours et passés de l'établissement courant, du plus récent au plus ancien. Modèle global
  // lu sous contexte tenant, sans `runAsSuperAdmin` ; l'établissement vient du contexte.
  findForEstablishment: () => Promise<EstablishmentGrantRow[]>
}
