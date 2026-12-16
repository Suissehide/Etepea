import { z } from 'zod/v4'

import { appointmentPatientResponseSchema } from './appointmentPatient.schema'
import { cuid } from './id.schema'
import {
  appointmentPatientSchema,
  appointmentSchema,
  slotSchema,
  thematicIdInputSchema,
} from './index'
import { planningConflictsSchema } from './planningConflict.schema'

export const appointmentResponseSchema = appointmentSchema.extend({
  id: cuid(),
  appointmentPatients: z.array(appointmentPatientResponseSchema),
  // Créneau du rendez-vous, avec ses réglages quand ils sont chargés : la fiche RDV y modifie la salle.
  slot: slotSchema
    .partial({ color: true, isIndividual: true, soignants: true })
    .extend({ id: cuid() })
    .optional()
    .nullable(),
})

export const appointmentsResponseSchema = z.array(appointmentResponseSchema)

export const appointmentWithConflictsResponseSchema =
  appointmentResponseSchema.extend({
    conflicts: planningConflictsSchema,
  })

export const getAppointmentByIdParamsSchema = z.object({
  appointmentID: cuid(),
})

export const createAppointmentSchema = appointmentSchema
  .pick({
    startDate: true,
    endDate: true,
    type: true,
  })
  .extend({
    slotID: cuid(),
    patientIDs: z.array(cuid()),
    subThematicId: thematicIdInputSchema,
    transmissionNotes: z.string().optional(),
    convocationSent: z.boolean().optional(),
  })

export const deleteAppointmentByIdParamsSchema = getAppointmentByIdParamsSchema

export const updateAppointmentByIdSchema = {
  params: getAppointmentByIdParamsSchema,
  body: appointmentSchema
    .omit({ slot: true, subThematic: true })
    .partial()
    .extend({
      slotID: cuid().optional(),
      subThematicId: thematicIdInputSchema,
      // Optionnel : omettre ce champ ne touche pas aux participants ;
      // un tableau vide supprime explicitement le rendez-vous.
      appointmentPatients: z
        .array(
          appointmentPatientSchema.omit({ patient: true }).partial().extend({
            id: cuid().optional(),
            patientID: cuid(),
          }),
        )
        .optional(),
    }),
}

export type AppointmentInput = z.infer<typeof appointmentSchema>
export type GetAppointmentByIdParams = z.infer<
  typeof getAppointmentByIdParamsSchema
>
export type CreateAppointmentBody = z.infer<typeof createAppointmentSchema>
export type UpdateAppointmentParams = z.infer<
  typeof updateAppointmentByIdSchema.params
>
export type UpdateAppointmentBody = z.infer<
  typeof updateAppointmentByIdSchema.body
>
export type DeleteAppointmentByIdParams = z.infer<
  typeof deleteAppointmentByIdParamsSchema
>
export type AppointmentResponse = z.infer<typeof appointmentResponseSchema>

const named = z.object({ name: z.string() }).nullable()
export const convocationsToSendResponseSchema = z.array(
  z.object({
    id: z.string(),
    patient: z.object({
      id: z.string(),
      firstName: z.string(),
      lastName: z.string(),
      birthDate: z.coerce.date().nullable(),
    }),
    appointment: z.object({
      id: z.string(),
      startDate: z.coerce.date(),
      type: z.enum(['ambulatory', 'hospital', 'telephonic']).nullable(),
      subThematic: named,
      slot: z.object({ thematic: named }),
    }),
  }),
)

export const announcedAbsencesResponseSchema = z.array(
  z.object({
    id: z.string(),
    patient: z.object({
      id: z.string(),
      firstName: z.string(),
      lastName: z.string(),
      birthDate: z.coerce.date().nullable(),
    }),
    appointment: z.object({
      id: z.string(),
      startDate: z.coerce.date(),
      type: z.enum(['ambulatory', 'hospital', 'telephonic']).nullable(),
      subThematic: named,
      slot: z.object({ thematic: named }),
    }),
    absenceAnnouncedAt: z.coerce.date(),
    absenceNote: z.string().nullable(),
    absenceHandledAt: z.coerce.date().nullable(),
  }),
)
