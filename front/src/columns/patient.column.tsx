import { Link, useParams } from '@tanstack/react-router'
import { createColumnHelper } from '@tanstack/react-table'
import dayjs, { type Dayjs } from 'dayjs'
import { AlertTriangle, ArrowUpRight, CalendarX2, Eye } from 'lucide-react'
import { useState } from 'react'

import {
  type Choice,
  choiceColumn,
  multiChoiceColumn,
} from '../components/table/choiceColumn.tsx'
import { Etiquette } from '../components/table/etiquette.tsx'
import type { Features } from '../components/table/features.ts'
import { Button } from '../components/ui/button.tsx'
import {
  CURRENT_ACTIVITY_OPTIONS,
  DISTANCE_OPTIONS,
  EDUCATION_LEVEL_OPTIONS,
  GENDER_OPTIONS,
  OCCUPATION_OPTIONS,
} from '../constants/patient.constant.ts'
import {
  fieldValue,
  formatFieldValue,
} from '../constants/serviceFieldTypes.tsx'
import type { PatientWithTags } from '../types/patient.ts'
import type {
  ServiceField,
  ServiceFieldCategory,
} from '../types/serviceField.ts'

const columnHelper = createColumnHelper<Features, PatientWithTags>()

// Etiquettes de parcours affichees avant le bouton de depliage : au-dela, la cellule tenait
// sur plusieurs lignes et faisait grandir toute la ligne du tableau.
const PARCOURS_REPLIES = 2

// Composant et non une fonction appelee dans `cell` : l'etat de depliage doit survivre aux
// rendus de `getPatientColumns`, qui recree les colonnes a chaque rendu de la page.
export function CelluleParcours({
  tags,
  couleurParTag,
}: {
  tags: string[]
  couleurParTag: Record<string, string>
}) {
  const [deploye, setDeploye] = useState(false)
  const caches = tags.length - PARCOURS_REPLIES
  const visibles = deploye ? tags : tags.slice(0, PARCOURS_REPLIES)

  return (
    <div className="flex flex-wrap gap-1">
      {visibles.map((tag) => (
        <Etiquette key={tag} couleur={couleurParTag[tag]} ton="neutre">
          {tag}
        </Etiquette>
      ))}
      {caches > 0 && (
        <Etiquette asChild ton="neutre">
          <button
            type="button"
            // `stopPropagation` : la ligne entiere ouvre la fiche du patient (`onRowClick`).
            onClick={(event) => {
              event.stopPropagation()
              setDeploye((ouvert) => !ouvert)
            }}
            aria-expanded={deploye}
            className="cursor-pointer hover:bg-gray-200"
          >
            {deploye ? 'Réduire' : `+${caches}`}
          </button>
        </Etiquette>
      )}
    </div>
  )
}

// Heures de séance : heure de Paris écrite en UTC, d'où `dayjs.utc` face au jour local.
export const libelleJour = (rdv: Dayjs, aujourdhui = dayjs()) => {
  const ecart = rdv
    .startOf('day')
    .diff(dayjs.utc(aujourdhui.format('YYYY-MM-DD')), 'day')
  if (ecart === 0) {
    return "Aujourd'hui"
  }
  if (ecart === 1) {
    return 'Demain'
  }
  return rdv.format(
    rdv.year() === aujourdhui.year() ? 'ddd D MMM' : 'ddd D MMM YYYY',
  )
}

export function CelluleProchainRdv({
  rdv: prochain,
}: {
  rdv: NonNullable<PatientWithTags['nextAppointment']>
}) {
  const { establishmentId, serviceId } = useParams({ strict: false })
  const rdv = dayjs.utc(prochain.startDate)
  const jour = libelleJour(rdv)
  const lieu = [prochain.thematic, prochain.location].filter(Boolean).join(', ')
  const contenu = (
    <>
      <span className="flex items-center gap-2">
        <span
          className={
            jour === "Aujourd'hui" ? 'font-medium text-primary' : 'font-medium'
          }
        >
          {jour}
        </span>
        <span className="tabular-nums text-muted-foreground">
          {rdv.format('HH:mm')}
        </span>
        <ArrowUpRight className="h-3 w-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
      </span>
      {lieu && (
        <span className="flex min-w-0 items-center gap-1.5 text-xs leading-4 text-muted-foreground">
          {prochain.color && (
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: prochain.color }}
            />
          )}
          <span className="truncate">{lieu}</span>
        </span>
      )}
    </>
  )
  const classe =
    'group -mx-1.5 flex min-w-0 flex-col rounded-md px-1.5 py-0.5 leading-5'
  if (!establishmentId || !serviceId) {
    return <span className={classe}>{contenu}</span>
  }
  return (
    <Link
      to="/e/$establishmentId/s/$serviceId/agenda"
      params={{ establishmentId, serviceId }}
      search={{ date: rdv.format('YYYY-MM-DD'), rdv: prochain.id }}
      // La ligne entière ouvre la fiche du patient (`onRowClick`).
      onClick={(event) => event.stopPropagation()}
      title={`Ouvrir l'agenda du ${rdv.format('dddd D MMMM')}${lieu ? `, ${lieu}` : ''}`}
      className={`${classe} hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
    >
      {contenu}
    </Link>
  )
}

type PatientActions = {
  onView: (id: string) => void
  fields: ServiceField[]
  categories: ServiceFieldCategory[]
  canReadClinical: boolean
}

const BOOLEAN_CHOICES: Choice[] = [
  { value: 'true', label: 'Oui' },
  { value: 'false', label: 'Non' },
]

// Une colonne optionnelle par champ configurable actif, texte long exclu (absent de la liste).
const fieldColumn = (f: ServiceField, group: string) => {
  const label = f.label
  // Choix archivés après les actifs : ils servent encore à libeller les anciennes valeurs.
  const choices = [
    ...f.choices.filter((c) => !c.archived),
    ...f.choices.filter((c) => c.archived),
  ].map((c) => ({ value: c.key, label: c.label }))
  const value = (row: PatientWithTags) => fieldValue(f, row)

  switch (f.type) {
    case 'choice':
      return choiceColumn<PatientWithTags>(
        f.key,
        (row) => {
          const v = value(row)
          return typeof v === 'string' ? v : undefined
        },
        { label, group, choices },
      )
    case 'multichoice':
      return multiChoiceColumn<PatientWithTags>(
        f.key,
        (row) => {
          const v = value(row)
          return Array.isArray(v) ? v.map(String) : undefined
        },
        { label, group, choices },
      )
    case 'boolean':
      return choiceColumn<PatientWithTags>(
        f.key,
        (row) => {
          const v = value(row)
          return typeof v === 'boolean' ? String(v) : undefined
        },
        { label, group, choices: BOOLEAN_CHOICES },
      )
    default:
      return columnHelper.accessor(
        (row) => {
          const v = value(row)
          return typeof v === 'number' || typeof v === 'string' ? v : undefined
        },
        {
          id: f.key,
          header: label,
          sortUndefined: 'last',
          cell: ({ getValue }) => formatFieldValue(f, getValue()),
          meta: { optional: { label, group } },
        },
      )
  }
}

const exitDateColumn = (group: string) =>
  columnHelper.accessor((row) => row.exitDate ?? undefined, {
    id: 'exitDate',
    header: 'Date de sortie',
    sortUndefined: 'last',
    cell: ({ getValue }) => {
      const value = getValue()
      return value ? dayjs.utc(value).format('DD/MM/YYYY') : null
    },
    meta: { optional: { label: 'Date de sortie', group } },
  })

const INFOS_GENERALES = 'Informations générales'
const PROFIL = 'Profil & Contexte'

const textColumn = (
  id: 'phone1' | 'phone2' | 'email' | 'referringCaregiver',
  label: string,
  group: string,
) =>
  columnHelper.accessor((row) => row[id] || undefined, {
    id,
    header: label,
    sortUndefined: 'last',
    meta: { optional: { label, group } },
  })

const patientChoiceColumn = (
  id:
    | 'gender'
    | 'distance'
    | 'educationLevel'
    | 'occupation'
    | 'currentActivity',
  label: string,
  group: string,
  choices: Choice[],
) =>
  choiceColumn<PatientWithTags>(id, (row) => row[id], { label, group, choices })

// Champs du patient (onglets « Informations générales » et « Profil & Contexte » de la fiche).
const patientInfoColumns = () => [
  patientChoiceColumn('gender', 'Genre', INFOS_GENERALES, GENDER_OPTIONS),
  columnHelper.accessor((row) => row.birthDate ?? undefined, {
    id: 'birthDate',
    header: 'Date de naissance',
    sortUndefined: 'last',
    cell: ({ getValue }) => {
      const value = getValue()
      return value ? dayjs.utc(value).format('DD/MM/YYYY') : null
    },
    meta: { optional: { label: 'Date de naissance', group: INFOS_GENERALES } },
  }),
  textColumn('phone1', 'Téléphone 1', INFOS_GENERALES),
  textColumn('phone2', 'Téléphone 2', INFOS_GENERALES),
  textColumn('email', 'Email', INFOS_GENERALES),
  textColumn('referringCaregiver', 'Soignant référent', INFOS_GENERALES),
  patientChoiceColumn(
    'distance',
    "Distance d'habitation",
    PROFIL,
    DISTANCE_OPTIONS,
  ),
  patientChoiceColumn(
    'educationLevel',
    "Niveau d'étude",
    PROFIL,
    EDUCATION_LEVEL_OPTIONS,
  ),
  patientChoiceColumn('occupation', 'Profession', PROFIL, OCCUPATION_OPTIONS),
  patientChoiceColumn(
    'currentActivity',
    'Activité actuelle',
    PROFIL,
    CURRENT_ACTIVITY_OPTIONS,
  ),
]

export const getPatientColumns = ({
  onView,
  fields,
  categories,
  canReadClinical,
}: PatientActions) => {
  const listed = fields
    .filter(
      (f) =>
        !f.archived &&
        f.type !== 'longtext' &&
        (canReadClinical || !f.clinical),
    )
    .sort((a, b) => a.order - b.order)
  // Colonnes de chaque catégorie active, dans l'ordre ; la date de sortie clôt la sienne.
  const categoryColumns = categories
    .filter((c) => !c.archived)
    .sort((a, b) => a.order - b.order)
    .flatMap((c) => [
      ...listed
        .filter((f) => f.categoryId === c.id)
        .map((f) => fieldColumn(f, c.label)),
      ...(c.dateField === 'exitDate' ? [exitDateColumn(c.label)] : []),
    ])

  return [
    columnHelper.display({
      id: 'enrollmentAlert',
      header: '',
      size: 72,
      cell: ({ row }) => {
        const count = row.original.enrollmentIssues?.length ?? 0
        const conflicts = row.original.appointmentConflicts ?? 0
        if (count === 0 && conflicts === 0) {
          return null
        }
        return (
          <div className="flex items-center justify-center gap-1">
            {count > 0 && (
              <Etiquette ton="alerte">
                <AlertTriangle className="w-3 h-3" />
                {count}
              </Etiquette>
            )}
            {conflicts > 0 && (
              <Etiquette
                ton="danger"
                title={`${conflicts} conflit${conflicts > 1 ? 's' : ''} : rendez-vous à la même heure`}
              >
                <CalendarX2 className="w-3 h-3" />
                {conflicts}
              </Etiquette>
            )}
          </div>
        )
      },
    }),
    columnHelper.accessor('lastName', {
      header: 'Nom',
    }),
    columnHelper.accessor('firstName', {
      header: 'Prénom',
    }),
    columnHelper.accessor((row) => row.nextAppointment?.startDate, {
      id: 'nextAppointment',
      header: 'Prochain RDV',
      size: 240,
      sortUndefined: 'last',
      cell: ({ row }) => {
        const prochain = row.original.nextAppointment
        return prochain ? <CelluleProchainRdv rdv={prochain} /> : null
      },
    }),
    columnHelper.accessor('pathwayTemplateTags', {
      id: 'pathwayTemplateTags',
      header: 'Parcours',
      size: 250,
      maxSize: 250,
      cell: ({ getValue, row }) => {
        const tags = getValue() ?? []
        if (tags.length === 0) {
          return null
        }

        return (
          <CelluleParcours
            tags={tags}
            couleurParTag={row.original.pathwayTagColors ?? {}}
          />
        )
      },
    }),
    ...patientInfoColumns(),
    ...categoryColumns,
    columnHelper.display({
      id: 'actions',
      header: '',
      size: 50,
      meta: {
        align: 'right',
      },
      cell: ({ row }) => {
        const patient = row.original
        return (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => onView(patient.id)}
            >
              <Eye className="w-3 h-3" />
            </Button>
          </div>
        )
      },
    }),
  ]
}
