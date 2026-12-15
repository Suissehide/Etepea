import { z } from 'zod/v4'

import { educationSchema } from '../../../../utils/education'
import { cuid } from './id.schema'

// Colonnes fixes du sous-dossier ; les champs configurables vivent dans `data` et `clinicalData`.
const patientServiceFileEntity = {
  // Referrals & Context
  referringCaregiver: z.string().optional().nullable(), // Soignant référent
  followUpToDo: z.string().optional().nullable(), // Suivi à régulariser

  // Notes
  notes: z.string().optional().nullable(),
  details: z.string().optional().nullable(),

  entryDate: z.coerce.date().optional().nullable(),
  exitDate: z.coerce.date().optional().nullable(),
}

// Le signal « suivi ailleurs » vit sur la lecture du patient, disponible avant tout sous-dossier local.
export const patientServiceFileResponseSchema = z.object({
  id: cuid(),
  patientId: z.string(),
  serviceId: z.string(),
  establishmentId: z.string(),
  createdAt: z.coerce.date(),
  ...patientServiceFileEntity,
  data: z.record(z.string(), z.unknown()),
  // Optionnel : le crochet clinique le retire pour qui n'a pas `clinical:read`.
  clinicalData: z.record(z.string(), z.unknown()).optional(),
  education: z.record(z.string(), z.unknown()).optional(),
})

export const patientServiceFileParamsSchema = z.object({
  patientID: cuid(),
})

export const upsertPatientServiceFileBodySchema = z.object({
  ...patientServiceFileEntity,
  data: z.record(z.string(), z.unknown()).optional(),
  clinicalData: z.record(z.string(), z.unknown()).optional(),
  // Remplace tout le suivi éducatif : le front envoie l'objet entier.
  education: educationSchema.optional(),
})

// Minimal à dessein : `alreadyFollowedHere` suffit à l'écran, sans contenu clinique ni identité.
export const attachPatientToCurrentServiceResponseSchema = z.object({
  patientId: cuid(),
  alreadyFollowedHere: z.boolean(),
})

export type PatientServiceFileResponse = z.infer<
  typeof patientServiceFileResponseSchema
>
export type PatientServiceFileParams = z.infer<
  typeof patientServiceFileParamsSchema
>
export type UpsertPatientServiceFileBody = z.infer<
  typeof upsertPatientServiceFileBodySchema
>
export type AttachPatientToCurrentServiceResponse = z.infer<
  typeof attachPatientToCurrentServiceResponseSchema
>
