import { escapeLikePattern } from './like-pattern'

// Filtre « compte » évalué en base (le filtre navigateur ne voyait que les 200 dernières lignes).
// Accepte l'identifiant exact ou un fragment de prénom/nom, sur les copies dénormalisées du journal :
// un audit montre le nom porté au moment de l'action, et une jointure vers `User` serait refusée par le garde-fou.
// Forme structurelle, sans type Prisma, pour servir aux deux dépôts.
export const platformCompteFilter = (
  compte: string | undefined,
): {
  OR?: (
    | { userID: string }
    | { userFirstName: { contains: string; mode: 'insensitive' } }
    | { userLastName: { contains: string; mode: 'insensitive' } }
  )[]
} => {
  if (!compte) {
    return {}
  }
  const fragment = escapeLikePattern(compte)
  return {
    OR: [
      { userID: compte },
      { userFirstName: { contains: fragment, mode: 'insensitive' } },
      { userLastName: { contains: fragment, mode: 'insensitive' } },
    ],
  }
}
