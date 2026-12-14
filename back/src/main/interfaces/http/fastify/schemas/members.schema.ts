import { z } from 'zod/v4'

import type { InvitationLinkState } from '../../../../types/domain/accessLink.domain.interface'
import { cuid } from './id.schema'

const establishmentRoleSchema = z.enum(['ADMIN', 'MEMBER'])
// Voir `service.schema.ts` : le service d'origine porte un identifiant `svc_...` fabrique par
// la migration du socle, jamais un cuid.
const assignmentSchema = z.object({
  serviceId: z.string().min(1),
  roleId: cuid(),
  soignantIds: z.array(cuid()).max(50).optional(),
})

// Un membre n'a qu'un rôle par service : deux affectations au même service
// sont une erreur de la requête, pas un conflit de base de données.
const assignmentsSchema = z
  .array(assignmentSchema)
  .refine(
    (assignments) =>
      new Set(assignments.map((a) => a.serviceId)).size === assignments.length,
    { message: 'Un service ne peut apparaitre qu une fois' },
  )

export const invitationStatusSchema = z.enum(['pending', 'expired']).nullable()

export const memberResponseSchema = z.object({
  id: z.string(),
  role: establishmentRoleSchema,
  user: z.object({
    id: z.string(),
    email: z.string(),
    firstName: z.string().nullable(),
    lastName: z.string().nullable(),
    deactivatedAt: z.coerce.date().nullable(),
    invitationStatus: invitationStatusSchema,
    invitationResendableAt: z.coerce.date().nullable(),
    // Connecté au moins une fois, puis plus depuis INACTIVITE_MOIS (contrôles de l'admin, MDS-60).
    dormant: z.boolean(),
  }),
  serviceMemberships: z.array(
    z.object({
      serviceId: z.string(),
      roleId: z.string(),
      soignantIds: z.array(z.string()),
    }),
  ),
})
export const membersResponseSchema = z.array(memberResponseSchema)

// Un statut, jamais la date : `lastLoginAt` est global et dirait l'activité dans les autres
// établissements. Jamais connecté : invitation en attente tant qu'un lien reste utilisable,
// expirée sinon. `null` : la personne s'est déjà connectée.
type UserWithLogin = { id: string; lastLoginAt: Date | null }

export const projectUserStatus = <T extends UserWithLogin>(
  { lastLoginAt, ...user }: T,
  links: ReadonlyMap<string, InvitationLinkState>,
) => {
  const link = lastLoginAt === null ? links.get(user.id) : undefined
  return {
    ...user,
    invitationStatus:
      lastLoginAt === null
        ? link?.active
          ? ('pending' as const)
          : ('expired' as const)
        : null,
    // Fin du délai entre deux renvois, pour griser le bouton ; null si le renvoi est possible.
    invitationResendableAt: link?.resendableAt ?? null,
  }
}

// Les seuls comptes dont le statut dépend d'un lien : ceux qui ne se sont jamais connectés.
export const neverLoggedIn = (users: UserWithLogin[]) =>
  users.filter((user) => user.lastLoginAt === null).map((user) => user.id)

export const INACTIVITE_MOIS = 6

const estDormant = (lastLoginAt: Date | null, maintenant = new Date()) => {
  const seuil = new Date(maintenant)
  seuil.setMonth(seuil.getMonth() - INACTIVITE_MOIS)
  return lastLoginAt !== null && lastLoginAt < seuil
}

export const projectMember = <T extends { user: UserWithLogin }>(
  row: T,
  links: ReadonlyMap<string, InvitationLinkState>,
) => ({
  ...row,
  user: {
    ...projectUserStatus(row.user, links),
    dormant: estDormant(row.user.lastLoginAt),
  },
})

export const updateMemberSchema = z.object({
  role: establishmentRoleSchema.optional(),
  services: assignmentsSchema.optional(),
})
// Meme raison : les appartenances des comptes preexistants portent `em_...`, fabrique par la
// migration du socle. Les valider en cuid rendait 400 sur TOUT membre d'avant le multi-tenant.
export const memberParamsSchema = z.object({ membershipId: z.string().min(1) })

// Comme `createEstablishmentSchema` : un compte existant garde son nom, jamais écrasé.
export const createMemberAccountSchema = z.object({
  email: z.email({
    error: (issue) =>
      issue.input === undefined ? 'Email is required' : 'Email is not valid',
  }),
  firstName: z.string().trim().optional(),
  lastName: z.string().trim().optional(),
  role: establishmentRoleSchema,
  services: assignmentsSchema.default([]),
})

// Jeton en clair, rendu une seule fois, jamais journalisé ni mis dans une URL.
const accessLinkSchema = z.object({ token: z.string() })

// Sans bloc `user` : le nom stocké et le cuid seraient des oracles d'existence. Seules les colonnes
// que l'appelant vient d'écrire. `GET /members` montre ensuite le titulaire, ce qui est inhérent.
export const createMemberAccountResponseSchema = z.object({
  member: z.object({
    id: z.string(),
    role: establishmentRoleSchema,
    serviceMemberships: z.array(
      z.object({ serviceId: z.string(), roleId: z.string() }),
    ),
  }),
  // null : compte déjà en poste ailleurs, rattaché sans lien.
  accessLink: accessLinkSchema.nullable(),
})

// `POST /e/:establishmentId/admin/members/:membershipId/access-link` :
// réémettre un lien pour un membre existant — la réinitialisation d'un accès oublié.
export const memberAccessLinkResponseSchema = z.object({
  accessLink: accessLinkSchema,
})

// Projection appliquée avant le schéma, seconde serrure si le schéma s'élargit un jour
// (member-account-projection.test.ts). Son branchement dans la route n'est pas testable par HTTP,
// Zod élaguant déjà.
export const projectCreatedMember = (member: {
  id: string
  role: 'ADMIN' | 'MEMBER'
  serviceMemberships: { serviceId: string; roleId: string }[]
}) => ({
  id: member.id,
  role: member.role,
  serviceMemberships: member.serviceMemberships,
})

export type MemberResponse = z.infer<typeof memberResponseSchema>
export type UpdateMemberBody = z.infer<typeof updateMemberSchema>
export type MemberParams = z.infer<typeof memberParamsSchema>
export type CreateMemberAccountBody = z.infer<typeof createMemberAccountSchema>
