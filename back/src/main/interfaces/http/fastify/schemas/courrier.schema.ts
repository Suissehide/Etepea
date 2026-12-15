import { z } from 'zod/v4'

import { cuid } from './id.schema'

export const letterTemplateResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  body: z.string(),
  displayOrder: z.number(),
  archivedAt: z.coerce.date().nullable(),
  updatedAt: z.coerce.date(),
})

export const createLetterTemplateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().max(300).nullish(),
  body: z.string().max(20_000),
})
export const updateLetterTemplateSchema = createLetterTemplateSchema
  .partial()
  .extend({
    displayOrder: z.number().int().min(0).optional(),
    archived: z.boolean().optional(),
  })
export const letterTemplateParamsSchema = z.object({ templateId: cuid() })
export const listLetterTemplatesQuerySchema = z.object({
  archived: z.stringbool().default(false),
})

export const patientDocumentResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  recipient: z.string().nullable(),
  content: z.string(),
  authorName: z.string().nullable(),
  createdAt: z.coerce.date(),
})
export const createPatientDocumentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  recipient: z.string().max(1000).nullish(),
  content: z.string().min(1).max(50_000),
})
export const patientDocumentParamsSchema = z.object({ patientID: cuid() })
