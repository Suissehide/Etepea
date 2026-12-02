import { z } from 'zod/v4'

import { cuid } from './id.schema'

const thematicRole = z.enum([
  'DIAGNOSTIC_EDUCATIF',
  'REACTUALISATION',
  'BILAN_DE_FIN',
])

export const subThematicResponseSchema = z.object({
  id: cuid(),
  name: z.string(),
  duration: z.number(),
  role: thematicRole.nullable(),
  thematics: z.array(z.object({ id: cuid(), name: z.string() })),
})

export const subThematicsResponseSchema = z.array(subThematicResponseSchema)

export const listSubThematicsQuerySchema = z.object({
  archived: z.stringbool().default(false),
})

export const subThematicParamsSchema = z.object({ subThematicID: cuid() })

export const createSubThematicSchema = z.object({
  name: z.string().trim().min(1),
  duration: z.number().int().positive(),
  role: thematicRole.nullish(),
  thematicIDs: z.array(cuid()).default([]),
})

export const updateSubThematicSchema = createSubThematicSchema
  .partial()
  .extend({ archived: z.boolean().optional() })

export type ListSubThematicsQuery = z.infer<typeof listSubThematicsQuerySchema>
export type SubThematicParams = z.infer<typeof subThematicParamsSchema>
export type CreateSubThematicBody = z.infer<typeof createSubThematicSchema>
export type UpdateSubThematicBody = z.infer<typeof updateSubThematicSchema>
