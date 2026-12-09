import { z } from 'zod/v4'

import { cuid } from './id.schema'

// Diagnostic de support : rattachements et dates, jamais de donnée patient (vérifié sur le corps brut).
const establishmentRoleSchema = z.enum(['ADMIN', 'MEMBER'])

export const accountMembershipSchema = z.object({
  establishmentId: z.string(),
  establishmentName: z.string(),
  role: establishmentRoleSchema,
  createdAt: z.coerce.date(),
})

// Noms visibles : le journal d'activité les rend déjà, et un nom de collègue n'est pas une donnée de santé.
export const accountSearchResponseSchema = z.object({
  id: z.string(),
  email: z.string(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  deactivatedAt: z.coerce.date().nullable(),
  lastLoginAt: z.coerce.date().nullable(),
  memberships: z.array(accountMembershipSchema),
})

export const searchAccountQuerySchema = z.object({
  email: z.email({
    error: (issue) =>
      issue.input === undefined ? 'Email is required' : 'Email is not valid',
  }),
})

// Seul recours pour un compte rattaché à plusieurs établissements ou super-admin, que la garde du jeton
// refuse aux administrateurs. `userId` venant du client n'est licite qu'ici, au périmètre plateforme.
export const superAdminUserParamsSchema = z.object({ userId: cuid() })

export const reissueAccessLinkResponseSchema = z.object({
  // Le jeton en clair, rendu une seule fois — voir `accessLink.domain.ts#issue`.
  accessLink: z.object({ token: z.string() }),
})

export type SearchAccountQuery = z.infer<typeof searchAccountQuerySchema>
export type SuperAdminUserParams = z.infer<typeof superAdminUserParamsSchema>
