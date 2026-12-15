import { createFileRoute, redirect } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useState } from 'react'

import DashboardLayout from '@/components/dashboard.layout.tsx'
import {
  MoveButtons,
  RestoreButton,
} from '@/components/settings/iconButton.tsx'
import { Tag } from '@/components/settings/tag.tsx'
import { VueSupprimesToggle } from '@/components/settings/vueSupprimesToggle.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Page, PageEntete } from '@/components/ui/page.tsx'
import { MultiSelect, Select } from '@/components/ui/select.tsx'
import { can } from '@/hooks/useCan.ts'
import { cn } from '@/libs/utils.ts'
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
              <Button
                onClick={() =>
                  createCompetence.mutate(
                    { label: 'Nouvelle compétence', dimension: 'auto_soins' },
                    { onSuccess: (c) => setSelectedId(c.id) },
                  )
                }
              >
                <Plus className="w-4 h-4" />
                Nouvelle compétence
              </Button>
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
              thematiques={(thematics ?? []).map((t) => ({
                value: t.id,
                label: t.name,
              }))}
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
  onEnregistrer: (
    patch: Pick<Competence, 'label' | 'dimension' | 'thematicIds'>,
  ) => void
  onSupprimer: () => void
}) {
  const [label, setLabel] = useState(competence.label)
  const [dimension, setDimension] = useState(competence.dimension)
  const [thematicIds, setThematicIds] = useState(competence.thematicIds)

  return (
    <aside className="bg-white border border-border rounded-lg p-4 flex flex-col gap-4 self-start">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="competence-label">Libellé</Label>
        <Input
          id="competence-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="competence-dimension">Dimension</Label>
        <Select
          id="competence-dimension"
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
        <Label htmlFor="competence-thematiques">
          Thématiques qui la travaillent
        </Label>
        <MultiSelect
          id="competence-thematiques"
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
