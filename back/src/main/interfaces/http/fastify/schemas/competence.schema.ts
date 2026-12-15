import { z } from 'zod/v4'

import { cuid } from './id.schema'

const dimension = z.enum(['auto_soins', 'adaptation'])

export const competenceResponseSchema = z.object({
  id: z.string(),
  label: z.string(),
  dimension,
  thematicIds: z.array(z.string()),
  displayOrder: z.number(),
  archivedAt: z.coerce.date().nullable(),
})
export const competencesResponseSchema = z.array(competenceResponseSchema)

export const createCompetenceSchema = z.object({
  label: z.string().trim().min(1).max(300),
  dimension,
  thematicIds: z.array(cuid()).max(50).optional(),
})
export const updateCompetenceSchema = createCompetenceSchema.partial().extend({
  displayOrder: z.number().int().min(0).optional(),
  archived: z.boolean().optional(),
})
export const competenceParamsSchema = z.object({ competenceId: cuid() })
export const listCompetencesQuerySchema = z.object({
  archived: z.stringbool().default(false),
})

export type CreateCompetenceBody = z.infer<typeof createCompetenceSchema>
export type UpdateCompetenceBody = z.infer<typeof updateCompetenceSchema>
export type CompetenceParams = z.infer<typeof competenceParamsSchema>
export type ListCompetencesQuery = z.infer<typeof listCompetencesQuerySchema>
