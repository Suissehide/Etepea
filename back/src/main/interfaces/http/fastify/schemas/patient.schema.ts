import { z } from 'zod/v4'

import { cuid } from './id.schema'

const patientEntity = {
  firstName: z.string(),
  lastName: z.string(),
  gender: z.string().optional().nullable(),
  birthDate: z.coerce.date().optional().nullable(),

  // Contact
  phone1: z.string().optional().nullable(),
  phone2: z.string().optional().nullable(),
  email: z.string().optional().nullable(),

  // Personal & Social Info
  distance: z.string().optional().nullable(), // Distance d'habitation
  educationLevel: z.string().optional().nullable(), // Niveau d’étude
  occupation: z.string().optional().nullable(), // Profession
  currentActivity: z.string().optional().nullable(), // Activité actuelle

  treatingPhysicianName: z.string().max(200).optional().nullable(),
  treatingPhysicianRpps: z.string().max(20).optional().nullable(),
  treatingPhysicianAddress: z.string().max(500).optional().nullable(),

  // Parcours, diagnostic et notes vivent dans patientServiceFile.schema.ts.
}

export const patientSchema = z.object({
  ...patientEntity,
})

export const enrollmentIssueSchema = z.object({
  id: cuid(),
  pathwayName: z.string().optional().nullable(),
  pathwayTemplateID: z.string(),
  reason: z.string(),
  startDate: z.coerce.date(),
  createdAt: z.coerce.date(),
})

export const patientResponseSchema = z.object({
  id: cuid(),
  ...patientEntity,
  enrollmentIssues: z.array(enrollmentIssueSchema).optional(),
})

export const patientsResponseSchema = z.array(patientResponseSchema)

// Vrai si le patient a un sous-dossier dans un autre service. Calculé, jamais écrit ; administratif,
// pas clinique. Seulement sur le détail : sur une liste il coûterait une requête par ligne. Absent
// quand le service ne suit pas ce patient : trouver quelqu'un ne doit pas révéler son suivi, et
// `false` en dirait autant que `true`.
export const patientDetailResponseSchema = patientResponseSchema.extend({
  followedElsewhere: z.boolean().optional(),
})

export const patientWithTagsResponseSchema = patientResponseSchema.extend({
  pathwayTemplateTags: z.array(z.string()),
  pathwayTagColors: z.record(z.string(), z.string()).optional(),
  appointmentConflicts: z.number().optional(),
  nextAppointment: z
    .object({
      id: z.string(),
      startDate: z.coerce.date(),
      thematic: z.string().nullable(),
      location: z.string().nullable(),
      color: z.string().nullable(),
    })
    .optional()
    .nullable(),
  // `null` sans sous-dossier dans ce service.
  entryDate: z.coerce.date().optional().nullable(),
  exitDate: z.coerce.date().optional().nullable(),
  referringCaregiver: z.string().optional().nullable(),
  data: z.record(z.string(), z.unknown()).optional(),
  clinicalData: z.record(z.string(), z.unknown()).optional(),
})

export const patientsWithTagsResponseSchema = z.array(
  patientWithTagsResponseSchema,
)

// Prénom ou nom exigé : sans filtre la recherche rendrait tout l'établissement.
export const searchPatientIdentityQuerySchema = z
  .object({
    firstName: z.string().trim().min(1).optional(),
    lastName: z.string().trim().min(1).optional(),
    birthDate: z.coerce.date().optional(),
  })
  .refine((query) => !!query.firstName || !!query.lastName, {
    message:
      'Un prénom ou un nom est requis pour rechercher une identité existante',
  })

// Identité seule, jamais le suivi ni le contenu ; `id` sert à choisir le résultat.
export const patientIdentityMatchSchema = z.object({
  id: cuid(),
  firstName: z.string(),
  lastName: z.string(),
  birthDate: z.coerce.date().nullable(),
  // Le service courant a-t-il deja un sous-dossier ? Faux = identite venue d'un autre service.
  inCurrentService: z.boolean(),
})

// `hasMore` dit seulement qu'il y a plus de vingt résultats : « affinez votre recherche ».
export const patientIdentitySearchResponseSchema = z.object({
  results: z.array(patientIdentityMatchSchema),
  hasMore: z.boolean(),
})

export type SearchPatientIdentityQuery = z.infer<
  typeof searchPatientIdentityQuerySchema
>

export const getPatientByIdParamsSchema = z.object({
  patientID: cuid(),
})

// `.strict()` : un champ de sous-dossier envoyé ici serait sinon retiré en silence.
export const createPatientSchema = z.object(patientEntity).strict()

export const deletePatientByIdParamsSchema = getPatientByIdParamsSchema

export const updatePatientByIdSchema = {
  params: getPatientByIdParamsSchema,
  body: patientSchema.partial().strict(),
}

export type PatientInput = z.infer<typeof patientSchema>
export type GetPatientByIdParams = z.infer<typeof getPatientByIdParamsSchema>
export type CreatePatientBody = z.infer<typeof createPatientSchema>
export type UpdatePatientParams = z.infer<typeof updatePatientByIdSchema.params>
export type UpdatePatientBody = z.infer<typeof updatePatientByIdSchema.body>
export type DeletePatientByIdParams = z.infer<
  typeof deletePatientByIdParamsSchema
>
export type PatientResponse = z.infer<typeof patientResponseSchema>
export type PatientDetailResponse = z.infer<typeof patientDetailResponseSchema>

export const timeOfDaySchema = z.enum(['ALL_DAY', 'MORNING', 'AFTERNOON'])

export const pathwayEnrollmentSchema = z.object({
  tag: z.string().min(1),
  timeOfDay: timeOfDaySchema,
  thematicID: cuid().optional(),
  subThematicID: cuid().optional(),
  type: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.enum(['ambulatory', 'hospital', 'telephonic']).optional(),
  ),
  transmissionNotes: z.string().optional(),
  convocationSent: z.boolean().optional(),
  duration: z.number().positive().optional(),
  // Date de début propre au parcours ; à défaut, celle de la requête.
  startDate: z.coerce.date().optional(),
})

export const enrollPatientInPathwaysSchema = z.object({
  // `.strict()`, même raison.
  patientData: patientSchema.strict(),
  startDate: z.coerce.date().optional(),
  pathways: z.array(pathwayEnrollmentSchema).min(1),
  // Les rendez-vous des optionnels doivent finir avant la fin du parcours principal.
  optionalsWithinPrincipal: z.boolean().optional(),
  optionalsAllowGaps: z.boolean().optional(),
})

export const enrollExistingPatientInPathwaysSchema = z.object({
  patientID: cuid(),
  startDate: z.coerce.date().optional(),
  pathways: z.array(pathwayEnrollmentSchema).optional().default([]),
  optionalsWithinPrincipal: z.boolean().optional(),
  optionalsAllowGaps: z.boolean().optional(),
})

export const enrollmentPreviewSchema = z.object({
  patientID: cuid().optional(),
  pathways: z.array(pathwayEnrollmentSchema),
  optionalsWithinPrincipal: z.boolean().optional(),
  optionalsAllowGaps: z.boolean().optional(),
})

export const enrollmentPreviewResponseSchema = z.array(
  z.object({
    tag: z.string(),
    startDate: z.date().nullable(),
    // Date « au plus tôt » retenue, saisie ou automatique.
    from: z.date(),
    reason: z.string().optional(),
  }),
)

export const enrollmentAppointmentSchema = z.object({
  id: cuid().optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  success: z.boolean(),
  error: z.string().optional(),
})

export const slotTemplateRefSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
})

export const enrollmentResultItemSchema = z.object({
  slotTemplate: slotTemplateRefSchema,
  appointments: z.array(enrollmentAppointmentSchema),
})

export const failedEnrollmentSchema = z.object({
  slotTemplate: slotTemplateRefSchema,
  reason: z.string(),
})

export const enrollmentResultSchema = z.object({
  patient: patientResponseSchema,
  enrollments: z.array(enrollmentResultItemSchema),
  failedEnrollments: z.array(failedEnrollmentSchema),
})

export type TimeOfDay = z.infer<typeof timeOfDaySchema>
export type PathwayEnrollment = z.infer<typeof pathwayEnrollmentSchema>
export type EnrollPatientInPathwaysBody = z.infer<
  typeof enrollPatientInPathwaysSchema
>
export type EnrollExistingPatientInPathwaysBody = z.infer<
  typeof enrollExistingPatientInPathwaysSchema
>
export type EnrollmentResult = z.infer<typeof enrollmentResultSchema>
export type EnrollmentPreviewBody = z.infer<typeof enrollmentPreviewSchema>

export const patientPathwayParamsSchema = z.object({
  patientID: cuid(),
  pathwayID: cuid(),
})
export type PatientPathwayParams = z.infer<typeof patientPathwayParamsSchema>

export const appointmentsCountResponseSchema = z.object({
  count: z.number(),
})

export const removeFromPathwayResponseSchema = z.object({
  deletedAppointments: z.number(),
  removedFromGroup: z.number(),
})

export const patientPathwayItemSchema = z.object({
  pathwayID: cuid(),
  templateID: z.string().nullable(),
  templateName: z.string().nullable(),
  templateColor: z.string().nullable(),
  templateMainTag: z.string().nullable(),
  startDate: z.coerce.date(),
  priority: z.number().int().nullable(),
})

export const patientPathwaysResponseSchema = z.array(patientPathwayItemSchema)

export const reorderPatientPathwaysBodySchema = z.object({
  pathwayIDs: z.array(cuid()),
})

export type PatientPathwayItem = z.infer<typeof patientPathwayItemSchema>
export type ReorderPatientPathwaysBody = z.infer<
  typeof reorderPatientPathwaysBodySchema
>
