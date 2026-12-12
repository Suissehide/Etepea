import type { Establishment } from '../../../generated/client'
import type { PlatformAccessLogPage } from '../infra/orm/repositories/activityLog.repository.interface'
import type {
  EstablishmentDetail,
  EstablishmentListRow,
} from '../infra/orm/repositories/establishment.repository.interface'

// Le premier administrateur d'un établissement neuf.
export type CreateEstablishmentInput = {
  name: string
  email: string
  firstName?: string
  lastName?: string
}

// Ni prénom ni nom en retour : ils refléteraient la valeur stockée d'un compte réutilisé, et l'écart avec
// la valeur soumise serait un oracle d'existence de comptes (super-admin-establishments.test.ts).
export type CreateEstablishmentResult = {
  establishment: Establishment
  // Le jeton en clair, rendu une seule fois — voir `AccessLinkDomainInterface.issue`.
  accessLink: { token: string }
}

export interface EstablishmentDomainInterface {
  // Un compte existant n'est ni écrasé ni recréé, seulement rattaché en ADMIN, avec un résultat identique.
  // `Boom.conflict` sans rien créer si le compte est désactivé : l'établissement serait inutilisable.
  createWithFirstAdmin: (
    input: CreateEstablishmentInput,
    issuedBy: string,
  ) => Promise<CreateEstablishmentResult>
  // Liste et compteurs : donnée de santé agrégée, bornée (voir `EstablishmentCounters`).
  list: () => Promise<EstablishmentListRow[]>
  // La ligne de la liste, plus services, membres et journal. `Boom.notFound` si l'id est inconnu.
  getById: (id: string) => Promise<EstablishmentDetail>
  // Le journal d'activité d'UN établissement, paginé (2026-10-01) : extrait de `getById`, qui le
  // rendait borné à 100 lignes et sans moyen d'aller au-delà. Voir l'implémentation pour pourquoi
  // cette route ne vérifie PAS l'existence de l'établissement (elle rend une page vide).
  activityLogFor: (
    id: string,
    params: { page: number; pageSize: number },
  ) => Promise<PlatformAccessLogPage>
  rename: (id: string, name: string) => Promise<Establishment>
  setDeactivated: (id: string, deactivated: boolean) => Promise<Establishment>
  // `Boom.badRequest` si le compte n'est pas un ADMIN actif de l'établissement.
  setPrincipalAdmin: (id: string, userId: string) => Promise<Establishment>
}
