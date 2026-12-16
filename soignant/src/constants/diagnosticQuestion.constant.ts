import type { FamilleType } from '../components/settings/editeur.tsx'
import type {
  DiagnosticQuestion,
  DiagnosticSection,
  QuestionType,
} from '../types/diagnosticEducatif.ts'

export const QUESTION_TYPES: {
  value: QuestionType
  label: string
  description: string
}[] = [
  { value: 'short_text', label: 'Texte court', description: 'Une ligne' },
  { value: 'long_text', label: 'Texte long', description: 'Notes libres' },
  {
    value: 'single_choice',
    label: 'Choix unique',
    description: 'Une réponse parmi une liste',
  },
  {
    value: 'multi_choice',
    label: 'Choix multiple',
    description: 'Plusieurs réponses',
  },
  {
    value: 'scale',
    label: 'Échelle',
    description: 'De 0 à 10, ou des niveaux nommés',
  },
  { value: 'yes_no', label: 'Oui / Non', description: 'Deux réponses' },
  {
    value: 'number',
    label: 'Nombre',
    description: 'Avec une unité : mmHg, %, cigarettes/j',
  },
  { value: 'date', label: 'Date', description: 'Un jour du calendrier' },
  {
    value: 'competence',
    label: 'Compétence',
    description: 'Du référentiel : non acquis, en cours, acquis',
  },
]

// Famille commune aux éditeurs de formulaire (icône et couleur du type).
export const QUESTION_FAMILLE: Record<QuestionType, FamilleType> = {
  short_text: 'court',
  long_text: 'long',
  single_choice: 'choix',
  multi_choice: 'multi',
  scale: 'echelle',
  yes_no: 'ouiNon',
  number: 'nombre',
  date: 'date',
  competence: 'competence',
}

export const QUESTION_TYPE_LABEL = Object.fromEntries(
  QUESTION_TYPES.map((t) => [t.value, t.label]),
) as Record<QuestionType, string>

export const NIVEAUX_COMPETENCE = ['Non acquis', 'En cours', 'Acquis']

export const nouvelId = (prefixe: string) =>
  `${prefixe}_${Math.random().toString(36).slice(2, 10)}`

// Réglages par défaut d'un type, pour une question neuve ou dupliquée sous un autre type.
export const questionParDefaut = (
  type: QuestionType,
  label = 'Nouvelle question',
): DiagnosticQuestion => {
  const base = { id: nouvelId('q'), label, type }
  if (type === 'single_choice' || type === 'multi_choice') {
    return { ...base, options: ['Choix 1', 'Choix 2'] }
  }
  if (type === 'scale') {
    return { ...base, min: 0, max: 10 }
  }
  return base
}

export const contenuDe = (sections: DiagnosticSection[]) => {
  const actives = sections.filter((s) => !s.archivedAt)
  const questions = actives.flatMap((s) =>
    s.questions.filter((q) => !q.archivedAt),
  ).length
  return `${actives.length} section${actives.length > 1 ? 's' : ''} · ${questions} question${questions > 1 ? 's' : ''}`
}
