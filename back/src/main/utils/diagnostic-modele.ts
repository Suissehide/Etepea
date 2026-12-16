import { z } from 'zod/v4'

// Types de question d'un modele de diagnostic educatif ; miroir dans soignant/src/types/diagnosticEducatif.ts.
export const QUESTION_TYPES = [
  'short_text',
  'long_text',
  'single_choice',
  'multi_choice',
  'scale',
  'yes_no',
  'number',
  'date',
  'competence',
] as const

export const questionSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(300),
  type: z.enum(QUESTION_TYPES),
  help: z.string().max(1000).nullish(),
  options: z.array(z.string().min(1).max(200)).max(50).nullish(),
  min: z.number().int().nullish(),
  max: z.number().int().nullish(),
  minLabel: z.string().max(100).nullish(),
  maxLabel: z.string().max(100).nullish(),
  unit: z.string().max(40).nullish(),
  competenceId: z.string().nullish(),
  // Obligatoire : signalée tant qu'elle est sans réponse.
  required: z.boolean().nullish(),
  archivedAt: z.string().nullish(),
})

export const sectionSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(200),
  group: z.string().max(200).default(''),
  archivedAt: z.string().nullish(),
  questions: z.array(questionSchema).max(200),
})

export const sectionsSchema = z
  .array(sectionSchema)
  .max(100)
  .refine(
    (sections) => {
      const ids = sections.flatMap((s) => s.questions.map((q) => q.id))
      return new Set(ids).size === ids.length
    },
    { message: 'Identifiants de question en double' },
  )

export const answerValueSchema = z.union([
  z.string().max(20000),
  z.number(),
  z.boolean(),
  z.array(z.string().max(200)).max(50),
  z.null(),
])

export const answersSchema = z.record(z.string(), answerValueSchema)

export type DiagnosticQuestion = z.infer<typeof questionSchema>
export type DiagnosticSection = z.infer<typeof sectionSchema>
export type DiagnosticAnswers = z.infer<typeof answersSchema>

// Une reponse vide ne compte pas : elle n'empeche pas de changer le type d'une question.
export const isAnswered = (value: unknown): boolean =>
  value !== null &&
  value !== undefined &&
  value !== '' &&
  !(Array.isArray(value) && value.length === 0)

const niveau = (id: string): DiagnosticQuestion => ({
  id,
  label: 'Niveau de maîtrise',
  type: 'scale',
  min: 1,
  max: 4,
  minLabel: 'Non acquis',
  maxLabel: 'Acquis',
})
const libre = (id: string, label = 'Précisions'): DiagnosticQuestion => ({
  id,
  label,
  type: 'long_text',
})
const court = (id: string, label: string): DiagnosticQuestion => ({
  id,
  label,
  type: 'short_text',
})
const autoEfficacite = (id: string): DiagnosticQuestion => ({
  id,
  label: "Sentiment d'auto-efficacité",
  type: 'scale',
  min: 0,
  max: 10,
  minLabel: 'Pas du tout capable',
  maxLabel: 'Tout à fait capable',
})
const etape = (id: string): DiagnosticQuestion => ({
  id,
  label: 'Étape de changement',
  type: 'single_choice',
  options: [
    'Pré-contemplation',
    'Contemplation',
    'Préparation',
    'Action',
    'Maintien',
  ],
  help: 'Stades de Prochaska : où en est le patient face à ce changement ?',
})
const savoirFaire = (
  id: string,
  label: string,
  prefix: string,
  extra: DiagnosticQuestion[] = [],
): DiagnosticSection => ({
  id,
  label,
  group: "Qu'est-ce qu'il sait ? Savoir-faire et savoir-être",
  questions: [
    niveau(prefix),
    ...extra,
    libre(`${prefix}Libre`),
    autoEfficacite(`${prefix}SentimentAutoEfficacite`),
    etape(`${prefix}EtapeChangement`),
  ],
})

// Le diagnostic cardio historique, a l'identique : les identifiants de question sont les anciens
// noms de colonne, que la migration 20261215000000 recopie dans `answers`.
export const MODELE_CARDIO: DiagnosticSection[] = [
  {
    id: 'facteurs_risque',
    label: 'Facteurs de risque',
    group: 'Facteurs de risque',
    questions: [
      court('facteursRisque', 'Facteurs de risque identifiés'),
      libre('contexte', 'Contexte'),
    ],
  },
  {
    id: 'qualite_vie',
    label: 'Qualité de vie',
    group: "Qu'est-ce qu'il fait ?",
    questions: [
      court('qualiteVie', 'Qualité de vie'),
      libre('qualiteVieLibre'),
      libre('viePersonnelle', 'Vie personnelle'),
      libre('vieProfessionnelle', 'Vie professionnelle'),
      libre('occupations', 'Occupations'),
      libre('loisirs', 'Loisirs'),
    ],
  },
  {
    id: 'implication',
    label: 'Implication',
    group: "Qu'est-ce qu'il a ?",
    questions: [
      court('implication', 'Implication du patient'),
      libre('implicationLibre'),
    ],
  },
  {
    id: 'priorite_sante',
    label: 'Priorité de santé',
    group: "Qu'est-ce qu'il a ?",
    questions: [
      court('prioriteSante', 'Priorité de santé'),
      libre('prioriteSanteLibre'),
    ],
  },
  {
    id: 'connaissances_maladie',
    label: 'Connaissances sur la maladie',
    group: "Qu'est-ce qu'il sait ? Savoir",
    questions: [
      court('connaissancesMaladie', 'Niveau de connaissance'),
      libre('connaissancesMaladieLibre'),
      libre('mecanismes', 'Mécanismes'),
      libre('localisations', 'Localisations'),
      libre('symptomes', 'Symptômes'),
      libre('chronicite', 'Chronicité'),
      libre('reagirSignesAlerte', "Réagir aux signes d'alerte"),
    ],
  },
  {
    id: 'identification_fdr',
    label: 'Identification de ses FDR',
    group: "Qu'est-ce qu'il sait ? Savoir",
    questions: [
      court('identificationFDR', 'Identification des FDR'),
      libre('identificationFDRLibre'),
      libre('ometFDR', 'FDR omis'),
    ],
  },
  savoirFaire(
    'gestion_tension_arterielle',
    'Tension artérielle',
    'gestionTensionArterielle',
  ),
  savoirFaire('gestion_hba1c', 'HbA1c', 'gestionHba1c'),
  savoirFaire('gestion_ldl', 'LDL', 'gestionLDL'),
  savoirFaire(
    'adhesion_traitement',
    'Adhésion au traitement',
    'adhesionTraitement',
  ),
  savoirFaire('alimentation', 'Alimentation', 'alimentation'),
  savoirFaire('gestion_stress', 'Gestion du stress', 'gestionStress'),
  {
    id: 'consommation_tabac',
    label: 'Tabac',
    group: "Qu'est-ce qu'il sait ? Savoir-faire et savoir-être",
    questions: [
      court('consommationTabac', 'Statut tabagique'),
      {
        id: 'consommationTabacNombreCigaretteJour',
        label: 'Cigarettes par jour',
        type: 'number',
        unit: 'cigarettes/j',
      },
      libre('consommationTabacLibre'),
      autoEfficacite('consommationTabacSentimentAutoEfficacite'),
      etape('consommationTabacEtapeChangement'),
    ],
  },
  savoirFaire('gestion_tour_taille', 'Tour de taille', 'gestionTourTaille'),
  savoirFaire('activite_physique', 'Activité physique', 'activitePhysique'),
  {
    id: 'gestion_fdr',
    label: 'Gestion des FDR',
    group: "Qu'est-ce qu'il sait ? Savoir-faire et savoir-être",
    questions: [{ ...niveau('gestionFDR'), label: 'Niveau global' }],
  },
  {
    id: 'profil_patient',
    label: 'Profil du patient',
    group: 'Qui est-il ?',
    questions: [
      court('impactSurQualiteVie', 'Impact sur la qualité de vie'),
      court('stadeAcceptationMaladie', "Stade d'acceptation de la maladie"),
      libre('soutienSocial', 'Soutien social'),
      libre('projetDeVie', 'Projet de vie'),
    ],
  },
  {
    id: 'objectifs_suivi',
    label: 'Objectifs et suivi',
    group: 'Qui est-il ?',
    questions: [
      libre('objectifsPatient', 'Objectifs du patient'),
      libre('objectifsSoignants', 'Objectifs soignants'),
      libre('suiviEducatifNegocie', 'Suivi éducatif négocié'),
      libre('rapatrier', 'Rapatrier'),
    ],
  },
]
