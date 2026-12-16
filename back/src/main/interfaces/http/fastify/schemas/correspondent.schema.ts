import { z } from 'zod/v4'

import { cuid } from './id.schema'

const texte = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v === undefined ? undefined : v || null))

export const correspondentResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  specialty: z.string().nullable(),
  rpps: z.string().nullable(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  mssante: z.string().nullable(),
  archivedAt: z.coerce.date().nullable(),
  patientCount: z.number(),
})

export const createCorrespondentSchema = z.object({
  name: z.string().trim().min(1).max(200),
  specialty: texte(120),
  rpps: texte(20),
  address: texte(500),
  phone: texte(40),
  mssante: texte(200),
})
export const updateCorrespondentSchema = createCorrespondentSchema
  .partial()
  .extend({ archived: z.boolean().optional() })
export const correspondentParamsSchema = z.object({ correspondentId: cuid() })
export const listCorrespondentsQuerySchema = z.object({
  archived: z.stringbool().default(false),
})
export const correspondentPatientResponseSchema = z.object({
  patientId: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  role: z.string().nullable(),
  isTreatingPhysician: z.boolean(),
})

export const patientCorrespondentResponseSchema = z.object({
  id: z.string(),
  correspondentId: z.string(),
  role: z.string().nullable(),
  isTreatingPhysician: z.boolean(),
  correspondent: correspondentResponseSchema.omit({ patientCount: true }),
})
export const patientCorrespondentParamsSchema = z.object({ patientID: cuid() })
export const patientCorrespondentLinkParamsSchema =
  patientCorrespondentParamsSchema.extend({ linkId: cuid() })
export const createPatientCorrespondentSchema = z.object({
  correspondentId: cuid(),
  role: texte(120),
  isTreatingPhysician: z.boolean().optional(),
})
export const updatePatientCorrespondentSchema = z.object({
  role: texte(120),
  isTreatingPhysician: z.boolean().optional(),
})
