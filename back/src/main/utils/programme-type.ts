import { z } from 'zod/v4'

// Programme type (MDS-45) : parcours, étapes, thématiques et compétences, sans soignant, salle ni patient.
// Même format pour l'export, l'import d'un fichier et la bibliothèque Etepea ; miroir dans soignant/src/types/programmeType.ts.
export const PROGRAMME_FORMAT = 'etepea-programme'

const heure = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure HH:MM')
const couleur = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Couleur #RRGGBB')

export const etapeSchema = z.object({
  offsetDays: z.number().int().min(0).max(3650),
  startTime: heure,
  endTime: heure,
  isIndividual: z.boolean(),
  capacity: z.number().int().min(1).max(500).nullish(),
  thematique: z.string().min(1).max(200).nullish(),
  description: z.string().max(2000).nullish(),
})

export const programmeTypeSchema = z.object({
  format: z.literal(PROGRAMME_FORMAT),
  // Version du modèle, pas du format : une bibliothèque mise à jour l'incrémente.
  version: z.number().int().min(1),
  name: z.string().min(1).max(200),
  description: z.string().max(2000).nullish(),
  parcours: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        color: couleur,
        mainTag: z.string().min(1).max(100),
        secondaryTags: z.array(z.string().min(1).max(100)).max(20).default([]),
        transmissionNotesRequired: z.boolean().default(false),
        firstAppointmentOnly: z.boolean().default(false),
        optional: z.boolean().default(false),
        etapes: z.array(etapeSchema).max(500),
      }),
    )
    .min(1)
    .max(20),
  thematiques: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        duration: z.number().int().min(1).max(1440).nullish(),
        pdfNotice: z.string().max(2000).nullish(),
        role: z
          .enum(['DIAGNOSTIC_EDUCATIF', 'REACTUALISATION', 'BILAN_DE_FIN'])
          .nullish(),
      }),
    )
    .max(200),
  competences: z
    .array(
      z.object({
        label: z.string().min(1).max(300),
        dimension: z.enum(['auto_soins', 'adaptation']),
        thematiques: z.array(z.string().min(1).max(200)).max(50).default([]),
      }),
    )
    .max(200)
    .default([]),
})

export type ProgrammeType = z.infer<typeof programmeTypeSchema>
export type ProgrammeTypeInput = z.input<typeof programmeTypeSchema>

// Les heures d'étape sont des `@db.Time` lus en UTC.
export const versHeure = (date: Date): string =>
  date.toISOString().slice(11, 16)
export const depuisHeure = (heure: string): Date =>
  new Date(`1970-01-01T${heure}:00.000Z`)

export const cleDeNom = (nom: string): string =>
  nom.trim().toLocaleLowerCase('fr')
