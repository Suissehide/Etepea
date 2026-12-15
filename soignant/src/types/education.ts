// Miroir de back/src/main/utils/education.ts et du modèle Competence (MDS-46).
export type CompetenceDimension = 'auto_soins' | 'adaptation'

export type Competence = {
  id: string
  label: string
  dimension: CompetenceDimension
  thematicIds: string[]
  displayOrder: number
  archivedAt: string | null
}

export type Niveau = 'non_acquis' | 'en_cours' | 'acquis'
export type Temps = 'entree' | 'en_cours' | 'fin'

export type Evaluation = { niveau: Niveau; date: string; par?: string | null }

export type Objectif = {
  id: string
  texte: string
  competenceId?: string | null
  priorite: 'haute' | 'moyenne' | 'basse'
  echeance?: string | null
  statut: 'en_cours' | 'atteint' | 'abandonne'
}

export type Education = {
  evaluations: Record<string, Partial<Record<Temps, Evaluation>>>
  objectifs: Objectif[]
  suiteProposee?: string | null
}

export const DIMENSIONS: { value: CompetenceDimension; label: string }[] = [
  { value: 'auto_soins', label: 'Auto-soins' },
  { value: 'adaptation', label: 'Adaptation' },
]

export const NIVEAU_LABEL: Record<Niveau, string> = {
  non_acquis: 'Non acquis',
  en_cours: 'En cours',
  acquis: 'Acquis',
}

export const TEMPS_LABEL: Record<Temps, string> = {
  entree: 'Entrée',
  en_cours: 'En cours',
  fin: 'Fin',
}
