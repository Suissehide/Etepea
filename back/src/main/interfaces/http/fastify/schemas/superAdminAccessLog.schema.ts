import { z } from 'zod/v4'

// `source` choisit un seul journal : leurs colonnes ne se recouvrent qu'en partie.
export const superAdminAccessLogSourceSchema = z.enum(['activite', 'acces'])

// Filtre « sans établissement » (lignes du script d'amorçage). Une valeur réservée plutôt qu'un second
// champ, pour qu'une demande contradictoire ne soit pas représentable ; un cuid ne vaut jamais ce mot.
export const SANS_ETABLISSEMENT = 'aucun'

// `compte` filtre en base par identifiant exact ou fragment de prénom/nom, sur les noms dénormalisés
// du journal (le nom porté au moment de l'action). Ne rapproche pas prénom et nom d'une même saisie.
export const superAdminAccessLogQuerySchema = z
  .object({
    source: superAdminAccessLogSourceSchema,
    establishmentId: z.string().optional(),
    compte: z.string().optional(),
    action: z.string().optional(),
    // Même pagination que le journal de l'établissement ; `max(100)` borne la requête.
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(50),
  })
  // `PatientAccessLog.establishmentId` n'est pas nullable : la combinaison n'a pas de sens, 400.
  .refine(
    (q) => !(q.source === 'acces' && q.establishmentId === SANS_ETABLISSEMENT),
    {
      path: ['establishmentId'],
      message:
        `establishmentId=${SANS_ETABLISSEMENT} n'a de sens que sur source=activite : ` +
        'PatientAccessLog.establishmentId est non nullable, aucune ligne de consultation ne ' +
        'peut etre sans etablissement.',
    },
  )

// Forme unique pour les deux sources, champs absents à `null`. La route construit le DTO champ par
// champ : `exportFilters` (texte libre) ne sort jamais. `patientId` est un identifiant, jamais un nom.
export const superAdminAccessLogEntryResponseSchema = z.object({
  id: z.string(),
  source: superAdminAccessLogSourceSchema,
  establishmentId: z.string().nullable(),
  serviceId: z.string().nullable(),
  userID: z.string(),
  userFirstName: z.string().nullable(),
  userLastName: z.string().nullable(),
  action: z.string(),
  createdAt: z.coerce.date(),
  entityType: z.string().nullable(),
  entityID: z.string().nullable(),
  patientId: z.string().nullable(),
  accesParOctroi: z.boolean().nullable(),
})

// `total` hors page rend la dernière page atteignable.
export const superAdminAccessLogsResponseSchema = z.object({
  data: z.array(superAdminAccessLogEntryResponseSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
})

export type SuperAdminAccessLogQuery = z.infer<
  typeof superAdminAccessLogQuerySchema
>
export type SuperAdminAccessLogEntry = z.infer<
  typeof superAdminAccessLogEntryResponseSchema
>
export type SuperAdminAccessLogPage = z.infer<
  typeof superAdminAccessLogsResponseSchema
>
