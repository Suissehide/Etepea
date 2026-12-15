import { z } from 'zod/v4'

// Suivi éducatif d'un patient dans un service (MDS-46) ; miroir dans soignant/src/types/education.ts.
// Évaluation saisie par le soignant, jamais calculée (garde-fou dispositif médical).
export const NIVEAUX = ['non_acquis', 'en_cours', 'acquis'] as const
export const TEMPS = ['entree', 'en_cours', 'fin'] as const

const evaluation = z.object({
  niveau: z.enum(NIVEAUX),
  date: z.string().max(40),
  par: z.string().max(200).nullish(),
})

export const objectifSchema = z.object({
  id: z.string().min(1).max(80),
  texte: z.string().trim().min(1).max(500),
  competenceId: z.string().nullish(),
  priorite: z.enum(['haute', 'moyenne', 'basse']).default('moyenne'),
  echeance: z.string().max(40).nullish(),
  statut: z.enum(['en_cours', 'atteint', 'abandonne']).default('en_cours'),
})

export const educationSchema = z.object({
  evaluations: z
    .record(z.string(), z.partialRecord(z.enum(TEMPS), evaluation))
    .default({}),
  objectifs: z.array(objectifSchema).max(100).default([]),
  suiteProposee: z.string().max(5000).nullish(),
})

export type Education = z.infer<typeof educationSchema>
