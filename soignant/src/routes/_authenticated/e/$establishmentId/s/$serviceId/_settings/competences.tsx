import { Button } from '@etepea/ui/button'
import { Input } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import { Page, PageEntete } from '@etepea/ui/page'
import {
  Popup,
  PopupBody,
  PopupContent,
  PopupFooter,
  PopupHeader,
  PopupTitle,
  PopupTrigger,
} from '@etepea/ui/popup'
import { MultiSelect, Select } from '@etepea/ui/select'
import type { Features } from '@etepea/ui/table/features'
import ReactTable from '@etepea/ui/table/reactTable'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { createColumnHelper } from '@tanstack/react-table'
import { Check, Pencil, Plus, Search, Trash, X } from 'lucide-react'
import { useId, useState } from 'react'

import { ConfirmDeleteForm } from '@/components/custom/popup/confirmDeleteForm.tsx'
import { EditSheet } from '@/components/custom/sheet/editSheet.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import {
  IconButton,
  MoveButtons,
  RestoreButton,
} from '@/components/settings/iconButton.tsx'
import { Tag } from '@/components/settings/tag.tsx'
import { VueSupprimesToggle } from '@/components/settings/vueSupprimesToggle.tsx'
import { can } from '@/hooks/useCan.ts'
import {
  useCompetenceMutations,
  useCompetencesQuery,
} from '@/queries/useCompetence.ts'
import { useThematicQueries } from '@/queries/useThematic.ts'
import {
  type Competence,
  type CompetenceDimension,
  DIMENSIONS,
} from '@/types/education.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'

export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/_settings/competences',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'diagnostic-templates:write')) {
      throw redirect({ to: '/e/$establishmentId/s/$serviceId/agenda', params })
    }
  },
  component: CompetencesSettings,
})

const colonne = createColumnHelper<Features, Competence>()

function CompetencesSettings() {
  const [supprimes, setSupprimes] = useState(false)
  const [recherche, setRecherche] = useState('')
  const [edition, setEdition] = useState<{
    competence: Competence
    key: number
  }>()
  const [aSupprimer, setASupprimer] = useState<string | null>(null)
  const { competences, isPending } = useCompetencesQuery(supprimes)
  const { thematics } = useThematicQueries()
  const { createCompetence, updateCompetence } = useCompetenceMutations()
  const nomThematique = new Map((thematics ?? []).map((t) => [t.id, t.name]))
  const thematiques = (thematics ?? []).map((t) => ({
    value: t.id,
    label: t.name,
  }))
  const terme = recherche.trim().toLowerCase()
  const modifier = (competence: Competence) =>
    setEdition({ competence, key: Date.now() })

  const echanger = (a: Competence, b: Competence | undefined) => {
    if (!b) {
      return
    }
    updateCompetence.mutate({ id: a.id, displayOrder: b.displayOrder })
    updateCompetence.mutate({ id: b.id, displayOrder: a.displayOrder })
  }

  const colonnes = (liste: Competence[]) => [
    colonne.accessor('label', { header: 'Libellé', enableSorting: false }),
    colonne.accessor('thematicIds', {
      header: 'Thématiques',
      enableSorting: false,
      cell: ({ getValue }) => {
        const ids = getValue()
        return ids.length === 0 ? (
          <span className="text-text-light">Aucune thématique</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {ids.map((id) => (
              <Tag key={id}>{nomThematique.get(id) ?? '?'}</Tag>
            ))}
          </div>
        )
      },
    }),
    colonne.display({
      id: 'actions',
      header: '',
      size: 180,
      meta: { align: 'right' },
      cell: ({ row }) => {
        const c = row.original
        if (supprimes) {
          return (
            <div className="flex justify-end">
              <RestoreButton
                onClick={() =>
                  updateCompetence.mutate({ id: c.id, archived: false })
                }
              />
            </div>
          )
        }
        const rang = liste.indexOf(c)
        return (
          <div className="flex justify-end gap-1">
            {!terme && (
              <MoveButtons
                upDisabled={rang === 0}
                downDisabled={rang === liste.length - 1}
                onUp={() => echanger(c, liste[rang - 1])}
                onDown={() => echanger(c, liste[rang + 1])}
              />
            )}
            <IconButton
              label="Modifier la compétence"
              onClick={() => modifier(c)}
            >
              <Pencil className="w-4 h-4" />
            </IconButton>
            <IconButton
              danger
              label="Supprimer"
              onClick={() => setASupprimer(c.id)}
            >
              <Trash className="w-4 h-4" />
            </IconButton>
          </div>
        )
      },
    }),
  ]

  return (
    <DashboardLayout>
      <Page>
        <PageEntete titre="Compétences">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              iconLeft={<Search className="w-4 h-4" />}
              type="text"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              onClear={() => setRecherche('')}
              placeholder="Libellé de la compétence..."
              className="w-72"
            />
            <VueSupprimesToggle
              feminin
              showDeleted={supprimes}
              onShowDeletedChange={setSupprimes}
              label="Compétences à afficher"
            />
            {!supprimes && (
              <NouvelleCompetence
                thematiques={thematiques}
                enCours={createCompetence.isPending}
                onCreer={(valeurs, fermer) =>
                  createCompetence.mutate(valeurs, { onSuccess: fermer })
                }
              />
            )}
          </div>
        </PageEntete>
        <p className="text-sm text-text-light">
          Ce que le patient apprend au fil du programme, évalué à l'entrée, en
          cours et en fin.
        </p>

        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-6">
          {DIMENSIONS.map((d) => {
            const liste = competences.filter(
              (c) =>
                c.dimension === d.value &&
                (!terme || c.label.toLowerCase().includes(terme)),
            )
            return (
              <section key={d.value} className="shrink-0 flex flex-col gap-2">
                <h2 className="text-sm font-semibold">{d.label}</h2>
                <ReactTable<Competence>
                  data={liste}
                  columns={colonnes(liste)}
                  filterId={`competence-${d.value}`}
                  isLoading={isPending}
                  emptyState="Aucune compétence"
                  autoRowHeight
                  fixedLayout
                  onRowClick={supprimes ? undefined : modifier}
                />
              </section>
            )
          })}
        </div>

        {edition && (
          <CompetenceSheet
            key={edition.key}
            competence={edition.competence}
            thematiques={thematiques}
            enCours={updateCompetence.isPending}
            onEnregistrer={(patch, fermer) =>
              updateCompetence.mutate(
                { id: edition.competence.id, ...patch },
                { onSuccess: fermer },
              )
            }
          />
        )}

        <ConfirmDeleteForm
          open={!!aSupprimer}
          setOpen={(open) => {
            if (!open) {
              setASupprimer(null)
            }
          }}
          onConfirm={() => {
            if (aSupprimer) {
              updateCompetence.mutate({ id: aSupprimer, archived: true })
            }
            setASupprimer(null)
          }}
          title="Supprimer la compétence"
          description="Elle n'est plus proposée à l'évaluation. Les évaluations déjà faites la conservent, et elle se restaure depuis le filtre « Supprimées »."
        />
      </Page>
    </DashboardLayout>
  )
}

function CompetenceSheet({
  competence,
  thematiques,
  enCours,
  onEnregistrer,
}: {
  competence: Competence
  thematiques: { value: string; label: string }[]
  enCours: boolean
  onEnregistrer: (patch: Valeurs, fermer: () => void) => void
}) {
  const [open, setOpen] = useState(true)
  const [label, setLabel] = useState(competence.label)
  const [dimension, setDimension] = useState(competence.dimension)
  const [thematicIds, setThematicIds] = useState(competence.thematicIds)

  return (
    <EditSheet
      open={open}
      onOpenChange={setOpen}
      title="Modifier la compétence"
      saving={enCours}
      onSave={() => {
        if (label.trim()) {
          onEnregistrer({ label: label.trim(), dimension, thematicIds }, () =>
            setOpen(false),
          )
        }
      }}
    >
      <ChampsCompetence
        valeurs={{ label, dimension, thematicIds }}
        thematiques={thematiques}
        onLabel={setLabel}
        onDimension={setDimension}
        onThematiques={setThematicIds}
      />
    </EditSheet>
  )
}

type Valeurs = Pick<Competence, 'label' | 'dimension' | 'thematicIds'>

function ChampsCompetence({
  valeurs: { label, dimension, thematicIds },
  thematiques,
  onLabel: setLabel,
  onDimension: setDimension,
  onThematiques: setThematicIds,
}: {
  valeurs: Valeurs
  thematiques: { value: string; label: string }[]
  onLabel: (v: string) => void
  onDimension: (v: CompetenceDimension) => void
  onThematiques: (v: string[]) => void
}) {
  const id = useId()
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-label`}>Libellé</Label>
        <Input
          id={`${id}-label`}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-dimension`}>Dimension</Label>
        <Select
          id={`${id}-dimension`}
          clearable={false}
          options={DIMENSIONS}
          value={dimension}
          onValueChange={(v) => setDimension(v as CompetenceDimension)}
        />
        <p className="text-xs text-text-light">
          Auto-soins ou adaptation, comme dans les recommandations HAS.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-thematiques`}>
          Thématiques qui la travaillent
        </Label>
        <MultiSelect
          id={`${id}-thematiques`}
          options={thematiques}
          value={thematicIds}
          onChange={setThematicIds}
          placeholder="Lier une thématique"
        />
        <p className="text-xs text-text-light">
          Les séances suivies de ces thématiques apparaissent à côté de
          l'évaluation.
        </p>
      </div>
    </>
  )
}

function NouvelleCompetence({
  thematiques,
  enCours,
  onCreer,
}: {
  thematiques: { value: string; label: string }[]
  enCours: boolean
  onCreer: (valeurs: Valeurs, fermer: () => void) => void
}) {
  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState('')
  const [dimension, setDimension] = useState<CompetenceDimension>('auto_soins')
  const [thematicIds, setThematicIds] = useState<string[]>([])

  const creer = () => {
    if (enCours || !label.trim()) {
      return
    }
    onCreer({ label: label.trim(), dimension, thematicIds }, () =>
      setOpen(false),
    )
  }

  return (
    <Popup
      modal={true}
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) {
          setLabel('')
          setDimension('auto_soins')
          setThematicIds([])
        }
      }}
    >
      <PopupTrigger asChild>
        <Button>
          <Plus className="w-4 h-4" />
          Nouvelle compétence
        </Button>
      </PopupTrigger>
      <PopupContent>
        <PopupHeader>
          <PopupTitle className="font-bold text-xl">
            Nouvelle compétence
          </PopupTitle>
        </PopupHeader>
        <PopupBody>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              creer()
            }}
            className="flex flex-col gap-4 max-w-md"
          >
            <ChampsCompetence
              valeurs={{ label, dimension, thematicIds }}
              thematiques={thematiques}
              onLabel={setLabel}
              onDimension={setDimension}
              onThematiques={setThematicIds}
            />
          </form>
        </PopupBody>
        <PopupFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            <X className="w-4 h-4" />
            Annuler
          </Button>
          <Button
            isLoading={enCours}
            disabled={enCours || !label.trim()}
            onClick={creer}
          >
            <Check className="w-4 h-4" />
            Créer
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}
