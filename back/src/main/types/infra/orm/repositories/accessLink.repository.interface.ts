import type { AccessLink, User } from '../../../../../generated/client'
import type { PrimaTransactionClient } from '../client'

export type AccessLinkEntityRepo = AccessLink

// Jointure minimale nécessaire à `AccessLinkDomain.consume` : seul `deactivatedAt` du compte
// cible importe, jamais le reste du profil — `select`, pas `include: true`.
export type AccessLinkWithUser = AccessLink & {
  user: Pick<User, 'id' | 'email' | 'deactivatedAt'>
}

export type AccessLinkCreateEntityRepo = {
  userId: string
  tokenHash: string
  createdBy: string
  expiresAt: Date
}

export type LatestAccessLink = {
  userId: string
  createdAt: Date
  usedAt: Date | null
  expiresAt: Date
}

export interface AccessLinkRepositoryInterface {
  findLatestCreatedAt: (userId: string) => Promise<Date | null>
  findLatestLinks: (userIds: string[]) => Promise<LatestAccessLink[]>
  // Invalide les liens non consommés du compte avant une réémission. Ne ferme pas la course entre deux
  // `issue` concurrents (voir `AccessLinkDomain.issue`). `client` : transaction de l'appelant, sinon `this.prisma`.
  invalidateActiveForUser: (
    userId: string,
    now: Date,
    client?: PrimaTransactionClient,
  ) => Promise<void>
  create: (
    params: AccessLinkCreateEntityRepo,
    client?: PrimaTransactionClient,
  ) => Promise<void>
  // Lecture SEULE, jamais de mutation : sert à distinguer un jeton inconnu (retourne `null`) d'un
  // jeton connu, pour lire le compte cible AVANT de décider de consommer.
  findByTokenHashWithUser: (
    tokenHash: string,
  ) => Promise<AccessLinkWithUser | null>
  // Usage unique tenu par la base (`updateMany` conditionné) : sous concurrence, un seul appel rend `true`.
  consumeIfActive: (tokenHash: string, now: Date) => Promise<boolean>
}
