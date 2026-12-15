import { z } from 'zod/v4'

import {
  answersSchema,
  sectionsSchema,
} from '../../../../utils/diagnostic-modele'
import { cuid } from './id.schema'

// Template schemas
export const diagnosticEducatifTemplateResponseSchema = z.object({
  id: cuid(),
  name: z.string(),
  description: z.string().nullable(),
  sections: z.array(z.any()),
  isDefault: z.boolean(),
  presetId: z.string().nullable(),
  presetCopiedAt: z.coerce.date().nullable(),
  presetUpdatedAt: z.coerce.date().nullish(),
  updatedAt: z.coerce.date(),
  archivedAt: z.coerce.date().nullable(),
})
export const diagnosticEducatifTemplatesResponseSchema = z.array(
  diagnosticEducatifTemplateResponseSchema,
)
const templateBody = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().max(1000).nullish(),
  sections: sectionsSchema.optional(),
  isDefault: z.boolean().optional(),
})
export const createDiagnosticEducatifTemplateSchema = templateBody.extend({
  // Copie d'un modele de la bibliotheque : les autres champs sont alors ignores.
  presetId: z.string().optional(),
})
export const updateDiagnosticEducatifTemplateSchema = {
  params: z.object({ templateId: cuid() }),
  body: templateBody.partial().extend({ archived: z.boolean().optional() }),
}
export const listDiagnosticTemplatesQuerySchema = z.object({
  archived: z.stringbool().default(false),
})
export const diagnosticTemplateParamsSchema = z.object({ templateId: cuid() })
export const answerCountsResponseSchema = z.record(z.string(), z.number())

export type ListDiagnosticTemplatesQuery = z.infer<
  typeof listDiagnosticTemplatesQuerySchema
>
export type CreateDiagnosticEducatifTemplateBody = z.infer<
  typeof createDiagnosticEducatifTemplateSchema
>
export type UpdateDiagnosticEducatifTemplateBody = z.infer<
  typeof updateDiagnosticEducatifTemplateSchema.body
>
export type UpdateDiagnosticEducatifTemplateParams = z.infer<
  typeof updateDiagnosticEducatifTemplateSchema.params
>
export type DiagnosticTemplateParams = z.infer<
  typeof diagnosticTemplateParamsSchema
>

// Bibliotheque (lecture service, ecriture super-admin)
export const diagnosticEducatifPresetResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  sections: z.array(z.any()),
  publishedAt: z.coerce.date().nullable(),
  archivedAt: z.coerce.date().nullable(),
  updatedAt: z.coerce.date(),
})
export const diagnosticEducatifPresetsResponseSchema = z.array(
  diagnosticEducatifPresetResponseSchema,
)
export const createDiagnosticEducatifPresetSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().max(1000).nullish(),
  sections: sectionsSchema.optional(),
  sourceId: z.string().optional(),
})
export const updateDiagnosticEducatifPresetSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(1000).nullish(),
  sections: sectionsSchema.optional(),
  published: z.boolean().optional(),
  archived: z.boolean().optional(),
})
export const presetParamsSchema = z.object({ presetId: z.string() })
export const listPresetsQuerySchema = listDiagnosticTemplatesQuerySchema

export type CreateDiagnosticEducatifPresetBody = z.infer<
  typeof createDiagnosticEducatifPresetSchema
>
export type UpdateDiagnosticEducatifPresetBody = z.infer<
  typeof updateDiagnosticEducatifPresetSchema
>
export type PresetParams = z.infer<typeof presetParamsSchema>

// Diagnostic schemas
export const diagnosticEducatifResponseSchema = z.object({
  id: cuid(),
  patientId: z.string(),
  templateId: z.string(),
  title: z.string().nullable(),
  answers: answersSchema,
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
})
export const diagnosticEducatifsResponseSchema = z.array(
  diagnosticEducatifResponseSchema,
)
export const createDiagnosticEducatifSchema = z.object({
  templateId: cuid(),
  title: z.string().max(200).nullish(),
  answers: answersSchema.optional(),
})
export const updateDiagnosticEducatifSchema = {
  params: z.object({ patientId: cuid(), diagnosticId: cuid() }),
  body: z.object({
    title: z.string().max(200).nullish(),
    answers: answersSchema.optional(),
  }),
}
export const diagnosticParamsSchema = z.object({
  patientId: cuid(),
  diagnosticId: cuid(),
})
export const diagnosticPatientParamsSchema = z.object({ patientId: cuid() })

export type CreateDiagnosticEducatifBody = z.infer<
  typeof createDiagnosticEducatifSchema
>
export type UpdateDiagnosticEducatifBody = z.infer<
  typeof updateDiagnosticEducatifSchema.body
>
export type UpdateDiagnosticEducatifParams = z.infer<
  typeof updateDiagnosticEducatifSchema.params
>
export type DiagnosticParams = z.infer<typeof diagnosticParamsSchema>
export type DiagnosticPatientParams = z.infer<
  typeof diagnosticPatientParamsSchema
>
