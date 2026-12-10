import { z } from 'zod/v4'

import { appointmentResponseSchema } from './appointment.schema'
import { cuid } from './id.schema'
import { slotSchema, thematicIdInputSchema } from './index'
import { pathwayResponseSchema } from './pathway.schema'
import { planningConflictsSchema } from './planningConflict.schema'
import { soignantResponseSchema } from './soignant.schema'

export const slotResponseSchema = slotSchema.extend({
  id: cuid(),
  soignants: z.array(soignantResponseSchema.extend({ id: cuid() })),
  pathway: pathwayResponseSchema
    .extend({
      id: cuid(),
    })
    .optional()
    .nullable(),
  appointments: z.array(
    appointmentResponseSchema.extend({
      id: cuid(),
    }),
  ),
})

export const slotsResponseSchema = z.array(slotResponseSchema)

export const slotWithConflictsResponseSchema = slotResponseSchema.extend({
  conflicts: planningConflictsSchema,
})

export const getSlotByIdParamsSchema = z.object({
  slotID: cuid(),
})

/**
 * Fenêtre optionnelle : sans elle, tous les créneaux sont renvoyés. Un créneau
 * est retenu dès qu'il chevauche la fenêtre.
 *
 * `from` inclusive, `to` EXCLUSIVE, dates seules acceptées (minuit UTC). Une
 * semaine du lundi au vendredi se demande `from=2026-08-31&to=2026-09-05` :
 * borner `to` au dernier jour affiché amputerait ce jour-là.
 */
export const getSlotsQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  // Seulement les créneaux où ce patient a un rendez-vous.
  patientID: cuid().optional(),
  // Tous les créneaux des parcours où ce patient a un rendez-vous, internes compris.
  pathwaysOfPatientID: cuid().optional(),
})

// Réglages saisis sur un créneau ; `soignantIDs` remplace la liste entière.
const slotSettingsInput = slotSchema
  .pick({
    locationID: true,
    description: true,
    color: true,
    isIndividual: true,
    capacity: true,
  })
  .extend({
    thematicId: thematicIdInputSchema,
    soignantIDs: z.array(cuid()).optional(),
  })

export const createSlotSchema = slotSchema
  .pick({
    startDate: true,
    endDate: true,
  })
  .extend(slotSettingsInput.shape)
  .extend({
    // Créneau dupliqué : la copie hérite de son parcours et de son étape.
    copiedFromSlotID: cuid().optional(),
  })

export const deleteSlotByIdParamsSchema = getSlotByIdParamsSchema

export const updateSlotByIdSchema = {
  params: getSlotByIdParamsSchema,
  body: slotSchema
    .pick({
      startDate: true,
      endDate: true,
      locked: true,
      archivedAt: true,
    })
    .extend(slotSettingsInput.shape)
    .partial(),
}

export type SlotInput = z.infer<typeof slotSchema>
export type GetSlotByIdParams = z.infer<typeof getSlotByIdParamsSchema>
export type GetSlotsQuery = z.infer<typeof getSlotsQuerySchema>
export type CreateSlotBody = z.infer<typeof createSlotSchema>
export type UpdateSlotParams = z.infer<typeof updateSlotByIdSchema.params>
export type UpdateSlotBody = z.infer<typeof updateSlotByIdSchema.body>
export type DeleteSlotByIdParams = z.infer<typeof deleteSlotByIdParamsSchema>
export type SlotResponse = z.infer<typeof slotResponseSchema>
