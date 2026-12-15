import type { ServicePermission } from '../utils/permissions.ts'

// Disposition de l'écran « Rôles » (maquette 24b, 2026-11-27) : les droits rangés par écran, en
// cartes, dans les familles du menu. Une paire lire/modifier devient un NIVEAU : chaque niveau
// liste TOUT ce qu'il accorde, « Modifier » inclut donc « Lire ». Chaque clé du catalogue figure
// une fois et une seule (vérifié par `roleLayout.test.ts`).

export type ToggleRow = {
  kind: 'toggle'
  label: string
  key: ServicePermission
  // Droit sans lequel celui-ci ne sert à rien : l'activer l'ajoute, le retirer retire celui-ci.
  requires?: ServicePermission
}

export type LevelRow = {
  kind: 'level'
  label: string
  // Du plus faible au plus fort ; « Aucun » est implicite, avant le premier.
  levels: readonly { label: string; keys: readonly ServicePermission[] }[]
}

export type PermissionRow = ToggleRow | LevelRow

export type PermissionCard = { title: string; rows: readonly PermissionRow[] }

export type PermissionSection = {
  title: string
  cards: readonly PermissionCard[]
}

export const NO_LEVEL = 'Aucun'

const toggle = (
  label: string,
  key: ServicePermission,
  requires?: ServicePermission,
): ToggleRow => ({
  kind: 'toggle',
  label,
  key,
  ...(requires && { requires }),
})

// Un geste du planning : il suppose de voir le planning.
const planning = (label: string, key: ServicePermission) =>
  toggle(label, key, 'planning:read')

const level = (
  label: string,
  lower: [string, ServicePermission],
  upper: [string, ServicePermission],
): LevelRow => ({
  kind: 'level',
  label,
  levels: [
    { label: lower[0], keys: [lower[1]] },
    { label: upper[0], keys: [lower[1], upper[1]] },
  ],
})

export const ROLE_LAYOUT: readonly PermissionSection[] = [
  {
    title: 'Quotidien',
    cards: [
      {
        title: 'Écrans',
        rows: [
          level(
            'Dashboard',
            ['Lecture seule', 'dashboard:read'],
            ['Créer et modifier', 'dashboard:write'],
          ),
          toggle('Agenda', 'agenda:read'),
          toggle('Liste des patients', 'patients:read'),
          toggle('Suivi', 'suivi:read'),
        ],
      },
      {
        title: 'Patients et rendez-vous',
        rows: [
          level(
            'Fiche patient',
            ['Ouvrir', 'patient:read'],
            ['Modifier', 'patient:write'],
          ),
          toggle('Ajouter un patient', 'patient:create'),
          toggle('Supprimer un patient', 'patient:delete'),
          level(
            'Données cliniques',
            ['Lire', 'clinical:read'],
            ['Modifier', 'clinical:write'],
          ),
          level(
            'Rendez-vous',
            ['Créer', 'appointment:create'],
            ['Créer et modifier', 'appointment:write'],
          ),
          toggle('Bouton « Nouveau rendez-vous »', 'appointment:shortcut'),
          toggle(
            'Chercher par « Un ou plusieurs parcours »',
            'appointment:search-pathways',
          ),
          toggle('Exporter en PDF', 'pdf:export'),
        ],
      },
      {
        title: 'Planning',
        rows: [
          toggle('Voir le planning', 'planning:read'),
          planning('Créer des créneaux', 'planning-slots:create'),
          planning(
            'Modifier et déplacer des créneaux',
            'planning-slots:update',
          ),
          planning('Supprimer des créneaux', 'planning-slots:delete'),
          planning(
            'Poser, modifier et retirer des parcours',
            'planning-pathways:write',
          ),
          planning('Bloquer des semaines', 'forbidden-weeks:write'),
          planning('Restaurer une suppression', 'planning:restore'),
          planning('Cycle de semaines', 'planning-cycle:write'),
          planning('Modèles de parcours', 'pathway-templates:write'),
        ],
      },
      {
        title: 'Tâches et notifications',
        rows: [
          level('Tâches', ['Voir', 'tasks:read'], ['Traiter', 'tasks:write']),
          toggle('Gérer ses propres notifications', 'notifications:own'),
        ],
      },
    ],
  },
  {
    title: 'Pilotage',
    cards: [
      {
        title: 'Pilotage',
        rows: [
          toggle('Activité du service', 'activity:read'),
          level(
            'Indicateurs',
            ['Voir', 'stats:read'],
            ['Saisir et régler', 'stats:write'],
          ),
        ],
      },
    ],
  },
  {
    title: 'Administration',
    cards: [
      {
        title: 'Organisation',
        rows: [
          toggle('Thématiques', 'thematics:write'),
          toggle('Soignants', 'soignants:write'),
          toggle('Salles', 'locations:write'),
        ],
      },
      {
        title: 'Patients',
        rows: [
          toggle('Fiche patient (champs)', 'patient-form:write'),
          toggle('Diagnostics éducatifs', 'diagnostic-templates:write'),
          toggle('Document patient', 'pdf-design:write'),
          toggle(
            'Espace patient (invitations, documents)',
            'patient-portal:manage',
          ),
        ],
      },
      {
        title: 'Équipe',
        rows: [
          level(
            'Membres du service',
            ['Voir', 'members:read'],
            ['Gérer', 'service-members:manage'],
          ),
          toggle("Journal d'activité", 'service-journal:read'),
          toggle('Journal des consultations de dossiers', 'consultations:read'),
        ],
      },
    ],
  },
]

export const rowKeys = (row: PermissionRow): ServicePermission[] =>
  row.kind === 'toggle'
    ? [row.key]
    : [...new Set(row.levels.flatMap((l) => l.keys))]

// Niveau affiché : le plus fort dont la clé propre (la dernière) est détenue. Une donnée
// ancienne « modifier sans lire » s'affiche donc « Modifier » ; la choisir la complète.
export function levelOf(row: LevelRow, permissions: readonly string[]): string {
  for (const l of [...row.levels].reverse()) {
    if (permissions.includes(l.keys.at(-1) as string)) {
      return l.label
    }
  }
  return NO_LEVEL
}

export function withLevel(
  row: LevelRow,
  permissions: readonly string[],
  label: string,
): string[] {
  const owned = new Set<string>(rowKeys(row))
  const kept = permissions.filter((p) => !owned.has(p))
  const chosen = row.levels.find((l) => l.label === label)
  return chosen ? [...kept, ...chosen.keys] : kept
}

// Active ou retire un interrupteur, avec le droit qu'il suppose (`requires`) : activer un geste
// du planning ajoute « Voir le planning », retirer « Voir le planning » retire ses gestes.
export function withToggle(
  row: ToggleRow,
  permissions: readonly string[],
  checked: boolean,
): string[] {
  if (checked) {
    const added = [row.key, ...(row.requires ? [row.requires] : [])]
    return [...permissions, ...added.filter((k) => !permissions.includes(k))]
  }
  const dependents = new Set<string>(
    allRows()
      .filter((r) => r.kind === 'toggle' && r.requires === row.key)
      .map((r) => (r as ToggleRow).key),
  )
  return permissions.filter((p) => p !== row.key && !dependents.has(p))
}

export const isGranted = (
  row: PermissionRow,
  permissions: readonly string[],
) =>
  row.kind === 'toggle'
    ? permissions.includes(row.key)
    : levelOf(row, permissions) !== NO_LEVEL

// Valeur lisible d'une ligne : « Voir », « Aucun », « accordé » / « retiré ».
export const rowValue = (row: PermissionRow, permissions: readonly string[]) =>
  row.kind === 'toggle'
    ? permissions.includes(row.key)
      ? 'ajouté'
      : 'retiré'
    : levelOf(row, permissions)

export const allRows = (): PermissionRow[] =>
  ROLE_LAYOUT.flatMap((s) => s.cards.flatMap((c) => c.rows))

// Lignes dont la valeur diffère entre deux jeux de droits.
export const changedRows = (
  before: readonly string[],
  after: readonly string[],
): PermissionRow[] =>
  allRows().filter((row) => rowValue(row, before) !== rowValue(row, after))
