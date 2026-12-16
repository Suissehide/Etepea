import { z } from 'zod/v4'

import { PATIENT_DOCUMENT_MAX_BYTES } from '../../../../domain/patientSpace.domain'
import {
  CAREGIVER_SCOPES,
  PORTAL_COLORS,
} from '../../../../utils/patient-portal'

// Schémas propres à l'espace patient : jamais ceux des routes soignant, qui portent du clinique.

const linkToken = z.string().min(20).max(200)

export const patientRequestLinkSchema = z.object({ email: z.email() })
export const patientStartLoginSchema = z.object({ token: linkToken })
export const patientVerifyCodeSchema = z.object({
  token: linkToken,
  code: z.string().regex(/^\d{6}$/),
})

const serviceInfoSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  hours: z.string().nullable(),
  absenceDelayHours: z.number().int(),
  // Clé de la palette de l'application (null : bleu Etepea) ; logo : id d'une image du service.
  color: z.string().nullable(),
  logoId: z.string().nullable(),
})

export const patientLoginStartSchema = z.object({
  maskedEmail: z.string(),
  establishmentName: z.string(),
  service: serviceInfoSchema.nullable(),
})

export const patientMeSchema = z.object({
  proche: z
    .object({ name: z.string(), scopes: z.array(z.string()) })
    .nullable(),
  firstName: z.string(),
  lastName: z.string(),
  // Adresse entière : le patient est connecté, c'est la sienne (masquée seulement avant connexion).
  email: z.string(),
  termsAcceptedAt: z.coerce.date().nullable(),
  termsVersion: z.string().nullable(),
  establishmentName: z.string(),
  services: z.array(serviceInfoSchema),
})

export const patientTermsSchema = z.object({
  version: z.string().trim().min(1).max(20),
})

export const patientAppointmentSchema = z.object({
  id: z.string(),
  serviceId: z.string(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  type: z.string().nullable(),
  title: z.string(),
  location: z.string().nullable(),
  isIndividual: z.boolean(),
  absenceAnnouncedAt: z.coerce.date().nullable(),
  canAnnounceAbsence: z.boolean(),
})

export const patientParcoursSchema = z.object({
  serviceId: z.string(),
  serviceName: z.string(),
  seances: z.array(
    z.object({
      title: z.string(),
      startDate: z.coerce.date(),
      etat: z.enum(['faite', 'a_venir', 'manquee', 'passee']),
    }),
  ),
  objectifs: z.array(
    z.object({
      texte: z.string(),
      statut: z.string(),
      echeance: z.string().nullable(),
    }),
  ),
})

export const patientAbsenceSchema = z.object({
  serviceId: z.string().min(1),
  note: z.string().trim().max(500).nullish(),
})

export const patientAppointmentParamsSchema = z.object({
  appointmentId: z.string().min(1),
})

export const patientDocumentSchema = z.object({
  id: z.string(),
  serviceId: z.string(),
  title: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  sharedAt: z.coerce.date(),
  readAt: z.coerce.date().nullable(),
})

export const patientDocumentParamsSchema = z.object({
  serviceId: z.string().min(1),
  documentId: z.string().min(1),
})

const caregiverScopesSchema = z
  .array(z.enum(CAREGIVER_SCOPES))
  .min(1)
  .transform((scopes) => [...new Set(scopes)])

export const patientCaregiverSchema = z.object({
  id: z.string(),
  name: z.string(),
  relation: z.string().nullable(),
  email: z.string(),
  scopes: z.array(z.string()),
  createdAt: z.coerce.date(),
  lastLoginAt: z.coerce.date().nullable(),
  invitationPending: z.boolean(),
})

export const patientCaregiverInviteSchema = z.object({
  name: z.string().trim().min(1).max(80),
  relation: z.string().trim().max(40).nullish(),
  email: z.email(),
  scopes: caregiverScopesSchema,
})

export const patientCaregiverUpdateSchema = z.object({
  scopes: caregiverScopesSchema,
})

export const patientCaregiverParamsSchema = z.object({
  caregiverId: z.string().min(1),
})

// ---- Côté soignant ----

export const portalPatientParamsSchema = z.object({
  patientID: z.string().min(1),
})

export const portalDocumentParamsSchema = z.object({
  patientID: z.string().min(1),
  documentId: z.string().min(1),
})

export const portalStatusSchema = z.object({
  account: z
    .object({
      email: z.string(),
      createdAt: z.coerce.date(),
      revokedAt: z.coerce.date().nullable(),
      lastLoginAt: z.coerce.date().nullable(),
      termsAcceptedAt: z.coerce.date().nullable(),
      termsVersion: z.string().nullable(),
      invitationPending: z.boolean(),
      reminderPush: z.boolean(),
      reminderEmail: z.boolean(),
      pushDevices: z.number().int(),
    })
    .nullable(),
  logs: z.array(
    z.object({
      id: z.string(),
      by: z.string().nullable(),
      action: z.string(),
      detail: z.string().nullable(),
      createdAt: z.coerce.date(),
    }),
  ),
  caregivers: z.array(patientCaregiverSchema),
  documents: z.array(
    patientDocumentSchema.extend({ sharedByName: z.string().nullable() }),
  ),
  patientEmail: z.string().nullable(),
})

export const portalInviteSchema = z.object({ email: z.email().optional() })
export const portalInviteResponseSchema = z.object({
  link: z.string(),
  status: portalStatusSchema,
})

const MAX_BASE64 = 4 * Math.ceil(PATIENT_DOCUMENT_MAX_BYTES / 3)
export const PORTAL_DOCUMENT_BODY_LIMIT = MAX_BASE64 + 64 * 1024

export const portalShareDocumentSchema = z.object({
  title: z.string().trim().min(1).max(120),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(['application/pdf']),
  base64: z
    .string()
    .min(1)
    .max(MAX_BASE64, { message: 'Ce document dépasse 8 Mo' })
    .regex(/^[A-Za-z0-9+/\r\n]+={0,2}$/),
})

export const portalSettingsSchema = z.object({
  phone: z.string().trim().max(40).nullable(),
  hours: z.string().trim().max(80).nullable(),
  absenceDelayHours: z.number().int().min(0).max(168),
  color: z
    .union([z.enum(PORTAL_COLORS), z.string().regex(/^#[0-9a-fA-F]{6}$/)])
    .nullable(),
  logoId: z.string().max(40).nullable(),
  // « SESSION » (soignants de la séance) et des rôles du service.
  absenceNotify: z.array(z.string().max(40)).max(30),
})
export const portalSettingsResponseSchema = serviceInfoSchema.extend({
  absenceNotify: z.array(z.string()),
  stats: z.object({
    invites: z.number().int(),
    ouverts: z.number().int(),
    absences: z.number().int(),
  }),
})

export const patientLogoParamsSchema = z.object({ serviceId: z.string() })
export const patientLogoSchema = z.object({
  mimeType: z.string(),
  base64: z.string(),
})
