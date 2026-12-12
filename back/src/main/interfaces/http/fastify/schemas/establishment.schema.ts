import { z } from 'zod/v4'

import { activityLogResponseSchema } from './activityLog.schema'

const establishmentRoleSchema = z.enum(['ADMIN', 'MEMBER'])

// Nom du premier administrateur optionnel : un compte existant garde le sien.
export const createEstablishmentSchema = z.object({
  name: z.string().trim().min(1, 'Establishment name is required'),
  email: z.email({
    error: (issue) =>
      issue.input === undefined ? 'Email is required' : 'Email is not valid',
  }),
  firstName: z.string().trim().optional(),
  lastName: z.string().trim().optional(),
})

// Même forme que le compte soit neuf ou réutilisé : renvoyer le nom stocké plutôt que le nom soumis
// trahirait l'existence du compte.
export const createEstablishmentResponseSchema = z.object({
  establishment: z.object({
    id: z.string(),
    name: z.string(),
    createdAt: z.coerce.date(),
    deactivatedAt: z.coerce.date().nullable(),
  }),
  // Jeton en clair, rendu une seule fois, jamais journalisé ni mis dans une URL.
  accessLink: z.object({
    token: z.string(),
  }),
})

export type CreateEstablishmentBody = z.infer<typeof createEstablishmentSchema>

// Clés exactes, figées par un test. `patientCount` : un nombre, jamais une identité. Voir
// `EstablishmentCounters` pour `lastActivityAt` et les compteurs.
export const establishmentListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: z.coerce.date(),
  deactivatedAt: z.coerce.date().nullable(),
  serviceCount: z.number(),
  accountCount: z.number(),
  patientCount: z.number(),
  // Désigné, ou à défaut le premier ADMIN actif ; `null` sans administrateur encore actif. Nom
  // visible : un collègue, pas un patient.
  principalAdmin: z
    .object({
      id: z.string(),
      email: z.string(),
      firstName: z.string().nullable(),
      lastName: z.string().nullable(),
    })
    .nullable(),
  lastActivityAt: z.coerce.date().nullable(),
})
export const establishmentListResponseSchema = z.array(
  establishmentListItemSchema,
)

export const renameEstablishmentSchema = z.object({
  name: z.string().trim().min(1, 'Establishment name is required'),
})
export type RenameEstablishmentBody = z.infer<typeof renameEstablishmentSchema>

export const renameEstablishmentResponseSchema =
  createEstablishmentResponseSchema.shape.establishment

export const setPrincipalAdminSchema = z.object({
  userId: z.string().trim().min(1, 'User id is required'),
})
export type SetPrincipalAdminBody = z.infer<typeof setPrincipalAdminSchema>

export const setEstablishmentDeactivatedSchema = z.object({
  deactivated: z.boolean(),
})
export type SetEstablishmentDeactivatedBody = z.infer<
  typeof setEstablishmentDeactivatedSchema
>

export const establishmentIdParamsSchema = z.object({ id: z.string() })
export type EstablishmentIdParams = z.infer<typeof establishmentIdParamsSchema>

// Désactivés compris dans les listes ; seuls les compteurs comptent l'utilisable.
const establishmentDetailServiceSchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: z.coerce.date(),
  deactivatedAt: z.coerce.date().nullable(),
})

// Nom visible — même principe que `principalAdmin`
// ci-dessus.
const establishmentDetailMemberSchema = z.object({
  id: z.string(),
  email: z.string(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  role: establishmentRoleSchema,
  createdAt: z.coerce.date(),
  deactivatedAt: z.coerce.date().nullable(),
  lastLoginAt: z.coerce.date().nullable(),
  serviceIds: z.array(z.string()),
})

// Le journal a sa propre route paginée.
export const establishmentDetailResponseSchema =
  establishmentListItemSchema.extend({
    services: z.array(establishmentDetailServiceSchema),
    members: z.array(establishmentDetailMemberSchema),
  })

// Même pagination que les deux autres journaux. Pas de `serviceId` dans la ligne.
export const establishmentActivityLogQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
})

export type EstablishmentActivityLogQuery = z.infer<
  typeof establishmentActivityLogQuerySchema
>

export const establishmentActivityLogResponseSchema = z.object({
  data: z.array(activityLogResponseSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
})
