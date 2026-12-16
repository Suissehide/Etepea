import { Button } from '@etepea/ui/button'
import { cn } from '@etepea/ui/cn'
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
import { createFileRoute, redirect } from '@tanstack/react-router'
import { Check, Plus, X } from 'lucide-react'
import { useId, useState } from 'react'

import DashboardLayout from '@/components/dashboard.layout.tsx'
import {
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

function CompetencesSettings() {
  const [supprimes, setSupprimes] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const { competences } = useCompetencesQuery(supprimes)
  const { thematics } = useThematicQueries()
  const { createCompetence, updateCompetence } = useCompetenceMutations()
  const nomThematique = new Map((thematics ?? []).map((t) => [t.id, t.name]))
  const thematiques = (thematics ?? []).map((t) => ({
    value: t.id,
    label: t.name,
  }))
  const selected = competences.find((c) => c.id === selectedId)

  const echanger = (a: Competence, b: Competence | undefined) => {
    if (!b) {
      return
    }
    updateCompetence.mutate({ id: a.id, displayOrder: b.displayOrder })
    updateCompetence.mutate({ id: b.id, displayOrder: a.displayOrder })
  }

  return (
    <DashboardLayout>
      <Page>
        <PageEntete titre="Compétences">
          <div className="flex items-center gap-3">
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
                  createCompetence.mutate(valeurs, {
                    onSuccess: (c) => {
                      setSelectedId(c.id)
                      fermer()
                    },
                  })
                }
              />
            )}
          </div>
        </PageEntete>
        <p className="text-sm text-text-light">
          Ce que le patient apprend au fil du programme, évalué à l'entrée, en
          cours et en fin.
        </p>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4">
          <div className="overflow-y-auto flex flex-col gap-4">
            {DIMENSIONS.map((d) => {
              const liste = competences.filter((c) => c.dimension === d.value)
              return (
                <section key={d.value} className="flex flex-col gap-2">
                  <h2 className="text-sm font-semibold">
                    {d.label}{' '}
                    <span className="font-normal text-text-light">
                      · {liste.length} compétence{liste.length > 1 ? 's' : ''}
                    </span>
                  </h2>
                  <ul className="bg-white border border-border rounded-lg divide-y divide-border">
                    {liste.map((c, rang) => (
                      <li
                        key={c.id}
                        className={cn(
                          'flex items-center gap-2 px-3 py-2',
                          c.id === selectedId && 'bg-primary/5',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(c.id)}
                          className="flex-1 min-w-0 text-left cursor-pointer flex flex-wrap items-center gap-2"
                        >
                          <span className="text-sm">{c.label}</span>
                          {c.thematicIds.length === 0 ? (
                            <span className="text-xs text-text-light">
                              Aucune thématique
                            </span>
                          ) : (
                            c.thematicIds.map((id) => (
                              <Tag key={id}>{nomThematique.get(id) ?? '?'}</Tag>
                            ))
                          )}
                        </button>
                        {supprimes ? (
                          <RestoreButton
                            onClick={() =>
                              updateCompetence.mutate({
                                id: c.id,
                                archived: false,
                              })
                            }
                          />
                        ) : (
                          <MoveButtons
                            upDisabled={rang === 0}
                            downDisabled={rang === liste.length - 1}
                            onUp={() => echanger(c, liste[rang - 1])}
                            onDown={() => echanger(c, liste[rang + 1])}
                          />
                        )}
                      </li>
                    ))}
                    {liste.length === 0 && (
                      <li className="px-3 py-3 text-sm text-text-light">
                        Aucune compétence.
                      </li>
                    )}
                  </ul>
                </section>
              )
            })}
          </div>

          {selected && !supprimes ? (
            <EditeurDeCompetence
              key={selected.id}
              competence={selected}
              thematiques={thematiques}
              enCours={updateCompetence.isPending}
              onEnregistrer={(patch) =>
                updateCompetence.mutate({ id: selected.id, ...patch })
              }
              onSupprimer={() => {
                updateCompetence.mutate({ id: selected.id, archived: true })
                setSelectedId(null)
              }}
            />
          ) : (
            <p className="text-sm text-text-light">
              Sélectionnez une compétence pour la modifier.
            </p>
          )}
        </div>
      </Page>
    </DashboardLayout>
  )
}

function EditeurDeCompetence({
  competence,
  thematiques,
  enCours,
  onEnregistrer,
  onSupprimer,
}: {
  competence: Competence
  thematiques: { value: string; label: string }[]
  enCours: boolean
  onEnregistrer: (patch: Valeurs) => void
  onSupprimer: () => void
}) {
  const [label, setLabel] = useState(competence.label)
  const [dimension, setDimension] = useState(competence.dimension)
  const [thematicIds, setThematicIds] = useState(competence.thematicIds)

  return (
    <aside className="bg-white border border-border rounded-lg p-4 flex flex-col gap-4 self-start">
      <ChampsCompetence
        valeurs={{ label, dimension, thematicIds }}
        thematiques={thematiques}
        onLabel={setLabel}
        onDimension={setDimension}
        onThematiques={setThematicIds}
      />
      <div className="flex justify-between gap-2 pt-2 border-t border-border">
        <Button variant="outline" size="sm" onClick={onSupprimer}>
          Supprimer
        </Button>
        <Button
          size="sm"
          disabled={!label.trim()}
          isLoading={enCours}
          onClick={() =>
            onEnregistrer({ label: label.trim(), dimension, thematicIds })
          }
        >
          Enregistrer
        </Button>
      </div>
    </aside>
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
