import { z } from 'zod/v4'

import { cuid } from './id.schema'

// Auteur, action, date, service et `accesParOctroi` ; jamais `patientId`, `exportCount` ni
// `exportFilters`. Le mode « strip » de Zod retire le reste. `accesParOctroi` distingue un accès de
// dépannage d'un accès de soin.
export const patientAccessLogEntryResponseSchema = z.object({
  id: cuid(),
  action: z.string(),
  createdAt: z.coerce.date(),
  serviceId: z.string(),
  userFirstName: z.string().nullable(),
  userLastName: z.string().nullable(),
  accesParOctroi: z.boolean(),
})

// Le `strip` s'applique toujours aux lignes de `data`.
export const patientAccessLogsResponseSchema = z.object({
  data: z.array(patientAccessLogEntryResponseSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
})

// Même pagination que les deux autres journaux, partagée par les routes service et administration.
export const patientAccessLogQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
})

export type PatientAccessLogQuery = z.infer<typeof patientAccessLogQuerySchema>

// `:patientID` : le garde-fou de démarrage attend ce nom sous le segment `/patient/`.
export const patientAccessLogServiceParamsSchema = z.object({
  patientID: cuid(),
})

export type PatientAccessLogServiceParams = z.infer<
  typeof patientAccessLogServiceParamsSchema
>

// `:patientID`, non renommé : la route est exemptée dans `EXEMPTED_ADMIN_PATIENT_ROUTES`.
export const patientAccessLogAdminParamsSchema = z.object({
  patientID: cuid(),
})

export type PatientAccessLogAdminParams = z.infer<
  typeof patientAccessLogAdminParamsSchema
>
