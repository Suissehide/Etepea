import {
  type ProgrammeType,
  type ProgrammeTypeInput,
  programmeTypeSchema,
} from '../programme-type'
import { READAPTATION_CARDIAQUE } from './readaptation-cardiaque'

// Bibliothèque Etepea (MDS-45). Trames à relire avec un soignant de la spécialité : elles suivent
// l'esprit des recommandations HAS sans les recopier, et chaque service ajuste sa copie.

type Etape = ProgrammeTypeInput['parcours'][number]['etapes'][number]
type Seance = [jour: number, debut: string, fin: string, thematique: string]

// Lundi = 0. Séances de groupe de huit, entretiens individuels.
const groupe = (semaine: number, [jour, debut, fin, thematique]: Seance) => ({
  offsetDays: semaine * 7 + jour,
  startTime: debut,
  endTime: fin,
  isIndividual: false,
  capacity: 8,
  thematique,
})
const individuel = (semaine: number, seance: Seance): Etape => ({
  ...groupe(semaine, seance),
  isIndividual: true,
  capacity: null,
})

// Les mêmes séances chaque semaine, puis un atelier par semaine dans l'ordre donné.
const cycle = (
  semaines: number,
  hebdo: Seance[],
  atelier: [jour: number, debut: string, fin: string],
  ateliers: string[],
): Etape[] => [
  ...Array.from({ length: semaines }, (_, s) =>
    hebdo.map((seance) => groupe(s, seance)),
  ).flat(),
  ...ateliers.map((thematique, s) => groupe(s, [...atelier, thematique])),
]

const debutEtFin = (semaines: number, jourFin = 4): Etape[] => [
  individuel(0, [0, '08:30', '09:30', 'Diagnostic éducatif']),
  individuel(semaines - 1, [
    jourFin,
    '15:00',
    '16:00',
    'Bilan de fin de programme',
  ]),
]

const ENCADREMENT = [
  { name: 'Diagnostic éducatif', duration: 60, role: 'DIAGNOSTIC_EDUCATIF' },
  { name: 'Bilan de fin de programme', duration: 60, role: 'BILAN_DE_FIN' },
] as const

const thematiques = (noms: string[], duree: number) =>
  noms.map((name) => ({ name, duration: duree }))

const BPCO_ATELIERS = [
  'Présentation du programme',
  'Comprendre ma BPCO',
  'Mes traitements inhalés',
  'Reconnaître et gérer une exacerbation',
  'Respiration et désencombrement',
  'Alimentation et BPCO',
  'Arrêt du tabac',
  'Vivre avec l’essoufflement au quotidien',
]

const REHABILITATION_RESPIRATOIRE: ProgrammeTypeInput = {
  format: 'etepea-programme',
  version: 1,
  name: 'Réhabilitation respiratoire (BPCO)',
  description:
    'Huit semaines en ambulatoire : réentraînement à l’effort trois fois par semaine, renforcement musculaire et un atelier d’éducation thérapeutique par semaine.',
  parcours: [
    {
      name: 'Réhabilitation respiratoire',
      color: '#0891b2',
      mainTag: 'BPCO',
      secondaryTags: ['Ambulatoire'],
      etapes: [
        ...debutEtFin(8),
        individuel(0, [0, '09:45', '10:30', 'Test de marche de 6 minutes']),
        individuel(7, [4, '14:00', '14:45', 'Test de marche de 6 minutes']),
        ...cycle(
          8,
          [
            [0, '10:45', '12:00', 'Réentraînement à l’effort'],
            [2, '09:00', '10:15', 'Réentraînement à l’effort'],
            [4, '09:00', '10:15', 'Réentraînement à l’effort'],
          ],
          [2, '10:30', '11:45'],
          BPCO_ATELIERS,
        ),
      ],
    },
  ],
  thematiques: [
    ...ENCADREMENT,
    { name: 'Test de marche de 6 minutes', duration: 45 },
    { name: 'Réentraînement à l’effort', duration: 75 },
    ...thematiques(BPCO_ATELIERS, 75),
  ],
  competences: [
    {
      label: 'Utiliser correctement ses dispositifs d’inhalation',
      dimension: 'auto_soins',
      thematiques: ['Mes traitements inhalés'],
    },
    {
      label:
        'Reconnaître les signes d’une exacerbation et appliquer son plan d’action',
      dimension: 'auto_soins',
      thematiques: ['Reconnaître et gérer une exacerbation'],
    },
    {
      label: 'Pratiquer une technique de respiration et de désencombrement',
      dimension: 'auto_soins',
      thematiques: ['Respiration et désencombrement'],
    },
    {
      label: 'Maintenir une activité physique régulière après le programme',
      dimension: 'auto_soins',
      thematiques: ['Réentraînement à l’effort'],
    },
    {
      label: 'Gérer son essoufflement dans les gestes du quotidien',
      dimension: 'adaptation',
      thematiques: ['Vivre avec l’essoufflement au quotidien'],
    },
  ],
}

const OBESITE_ATELIERS = [
  'Présentation du programme',
  'Comprendre mon poids',
  'Équilibre alimentaire',
  'Faire ses courses et lire les étiquettes',
  'Faim, satiété et émotions',
  'Atelier cuisine',
  'Bouger au quotidien',
  'Sommeil et rythme de vie',
  'Image de soi',
  'Repas à l’extérieur et occasions festives',
  'Gérer les écarts sans culpabiliser',
  'Tenir dans la durée',
]

const OBESITE: ProgrammeTypeInput = {
  format: 'etepea-programme',
  version: 1,
  name: 'Obésité et santé métabolique',
  description:
    'Douze semaines, une demi-journée par semaine : activité physique adaptée, atelier collectif et suivi diététique individuel toutes les quatre semaines.',
  parcours: [
    {
      name: 'Obésité, demi-journée hebdomadaire',
      color: '#ea580c',
      mainTag: 'Obésité',
      secondaryTags: ['Ambulatoire'],
      etapes: [
        ...debutEtFin(12, 1),
        ...cycle(
          12,
          [[1, '09:00', '10:00', 'Activité physique adaptée']],
          [1, '10:15', '11:30'],
          OBESITE_ATELIERS,
        ),
        ...[2, 6, 10].map((s) =>
          individuel(s, [1, '11:45', '12:30', 'Consultation diététique']),
        ),
      ],
    },
  ],
  thematiques: [
    ...ENCADREMENT,
    { name: 'Activité physique adaptée', duration: 60 },
    { name: 'Consultation diététique', duration: 45 },
    ...thematiques(OBESITE_ATELIERS, 75),
  ],
  competences: [
    {
      label:
        'Composer des repas équilibrés adaptés à ses goûts et à son budget',
      dimension: 'auto_soins',
      thematiques: ['Équilibre alimentaire', 'Atelier cuisine'],
    },
    {
      label: 'Lire une étiquette et comparer deux produits',
      dimension: 'auto_soins',
      thematiques: ['Faire ses courses et lire les étiquettes'],
    },
    {
      label: 'Intégrer une activité physique dans sa semaine',
      dimension: 'auto_soins',
      thematiques: ['Bouger au quotidien', 'Activité physique adaptée'],
    },
    {
      label: 'Distinguer la faim physique de l’envie de manger',
      dimension: 'adaptation',
      thematiques: ['Faim, satiété et émotions'],
    },
    {
      label: 'Se fixer un objectif réaliste et le réajuster',
      dimension: 'adaptation',
      thematiques: [
        'Gérer les écarts sans culpabiliser',
        'Tenir dans la durée',
      ],
    },
  ],
}

const LOMBALGIE_ATELIERS = [
  'Comprendre ma lombalgie',
  'Douleur et mouvement',
  'Gestes et postures au quotidien',
  'Gérer la douleur et le stress',
  'Préparer la reprise du travail',
]

const PROTHESE_ATELIERS = [
  'Vivre avec ma prothèse',
  'Prévenir les chutes et les luxations',
  'Reprendre mes activités',
]

const LOCOMOTEUR: ProgrammeTypeInput = {
  format: 'etepea-programme',
  version: 1,
  name: 'Locomoteur : lombalgie et prothèse',
  description:
    'Deux parcours : lombalgie chronique sur cinq semaines (réentraînement trois fois par semaine) et suite d’une prothèse de hanche ou de genou sur quatre semaines.',
  parcours: [
    {
      name: 'Lombalgie chronique',
      color: '#7c3aed',
      mainTag: 'Lombalgie',
      secondaryTags: ['Locomoteur'],
      etapes: [
        ...debutEtFin(5),
        ...cycle(
          5,
          [
            [0, '14:00', '15:30', 'Réentraînement et renforcement'],
            [2, '14:00', '15:30', 'Réentraînement et renforcement'],
            [4, '14:00', '15:30', 'Réentraînement et renforcement'],
          ],
          [3, '14:00', '15:15'],
          LOMBALGIE_ATELIERS,
        ),
      ],
    },
    {
      name: 'Après une prothèse de hanche ou de genou',
      color: '#a855f7',
      mainTag: 'Prothèse',
      secondaryTags: ['Locomoteur'],
      etapes: [
        ...debutEtFin(4),
        ...cycle(
          4,
          [
            [1, '10:00', '11:00', 'Réentraînement et renforcement'],
            [3, '10:00', '11:00', 'Réentraînement et renforcement'],
          ],
          [3, '11:15', '12:30'],
          PROTHESE_ATELIERS,
        ),
      ],
    },
  ],
  thematiques: [
    ...ENCADREMENT,
    { name: 'Réentraînement et renforcement', duration: 90 },
    ...thematiques([...LOMBALGIE_ATELIERS, ...PROTHESE_ATELIERS], 75),
  ],
  competences: [
    {
      label: 'Expliquer pourquoi bouger aide à réduire la douleur',
      dimension: 'auto_soins',
      thematiques: ['Comprendre ma lombalgie', 'Douleur et mouvement'],
    },
    {
      label: 'Adopter des gestes protecteurs au travail et à la maison',
      dimension: 'auto_soins',
      thematiques: ['Gestes et postures au quotidien'],
    },
    {
      label: 'Réaliser seul son programme d’exercices',
      dimension: 'auto_soins',
      thematiques: ['Réentraînement et renforcement'],
    },
    {
      label: 'Connaître les mouvements à éviter avec sa prothèse',
      dimension: 'auto_soins',
      thematiques: ['Prévenir les chutes et les luxations'],
    },
    {
      label: 'Faire face à une poussée douloureuse sans s’arrêter de bouger',
      dimension: 'adaptation',
      thematiques: ['Gérer la douleur et le stress'],
    },
  ],
}

const AVC_ATELIERS = [
  'Présentation du programme',
  'Comprendre l’AVC',
  'Reconnaître les signes d’alerte',
  'Mes facteurs de risque',
  'Mes traitements',
  'Tension artérielle et automesure',
  'Alimentation et prévention',
  'Fatigue, humeur et vie quotidienne',
  'Place des aidants',
  'Reprendre la conduite et ses activités',
]

const AVC: ProgrammeTypeInput = {
  format: 'etepea-programme',
  version: 1,
  name: 'AVC et prévention neuro-vasculaire',
  description:
    'Cinq semaines, deux demi-journées par semaine : activité physique adaptée et ateliers sur les signes d’alerte, les facteurs de risque et la vie après l’AVC, ouverts aux aidants.',
  parcours: [
    {
      name: 'Après un AVC',
      color: '#dc2626',
      mainTag: 'AVC',
      secondaryTags: ['Neuro'],
      etapes: [
        ...debutEtFin(5, 3),
        ...cycle(
          5,
          [
            [1, '14:00', '15:00', 'Activité physique adaptée'],
            [3, '14:00', '15:00', 'Activité physique adaptée'],
          ],
          [1, '15:15', '16:30'],
          AVC_ATELIERS.slice(0, 5),
        ),
        ...AVC_ATELIERS.slice(5).map((thematique, s) =>
          groupe(s, [3, '15:15', '16:30', thematique]),
        ),
      ],
    },
  ],
  thematiques: [
    ...ENCADREMENT,
    { name: 'Activité physique adaptée', duration: 60 },
    ...thematiques(AVC_ATELIERS, 75),
  ],
  competences: [
    {
      label: 'Reconnaître les signes d’un AVC et appeler le 15',
      dimension: 'auto_soins',
      thematiques: ['Reconnaître les signes d’alerte'],
    },
    {
      label: 'Mesurer sa tension et noter les résultats',
      dimension: 'auto_soins',
      thematiques: ['Tension artérielle et automesure'],
    },
    {
      label: 'Prendre son traitement antithrombotique sans oubli',
      dimension: 'auto_soins',
      thematiques: ['Mes traitements'],
    },
    {
      label: 'Agir sur au moins un facteur de risque',
      dimension: 'auto_soins',
      thematiques: ['Mes facteurs de risque', 'Alimentation et prévention'],
    },
    {
      label: 'Organiser son quotidien en tenant compte de la fatigue',
      dimension: 'adaptation',
      thematiques: ['Fatigue, humeur et vie quotidienne'],
    },
  ],
}

// Identifiant stable dans l'URL ; l'ordre est celui proposé à l'écran.
export const BIBLIOTHEQUE_PROGRAMMES: Record<string, ProgrammeType> =
  Object.fromEntries(
    Object.entries({
      'readaptation-cardiaque': READAPTATION_CARDIAQUE,
      'rehabilitation-respiratoire': REHABILITATION_RESPIRATOIRE,
      obesite: OBESITE,
      locomoteur: LOCOMOTEUR,
      avc: AVC,
    }).map(([id, p]) => [id, programmeTypeSchema.parse(p)]),
  )
