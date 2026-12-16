import { Button } from '@etepea/ui/button'
import { cn } from '@etepea/ui/cn'
import { Input, TextArea } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import { Page, PageEntete } from '@etepea/ui/page'
import { ToggleGroup, ToggleGroupItem } from '@etepea/ui/toggleGroup'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { Plus, Trash2 } from 'lucide-react'
import { Fragment, useRef, useState } from 'react'

import DashboardLayout from '@/components/dashboard.layout.tsx'
import { RestoreButton } from '@/components/settings/iconButton.tsx'
import { VueSupprimesToggle } from '@/components/settings/vueSupprimesToggle.tsx'
import {
  CHAMPS_DE_FUSION,
  LIBELLE_CHAMP,
} from '@/constants/courrier.constant.ts'
import { can } from '@/hooks/useCan.ts'
import {
  useCourrierMutations,
  useLetterTemplatesQuery,
} from '@/queries/useCourrier.ts'
import type { LetterTemplate } from '@/types/courrier.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'

export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/_settings/courriers',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'diagnostic-templates:write')) {
      throw redirect({ to: '/e/$establishmentId/s/$serviceId/agenda', params })
    }
  },
  component: CourriersSettings,
})

function CourriersSettings() {
  const [supprimes, setSupprimes] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const { templates } = useLetterTemplatesQuery(supprimes)
  const { createTemplate, updateTemplate } = useCourrierMutations()
  const selected = templates.find((t) => t.id === selectedId) ?? templates[0]

  return (
    <DashboardLayout>
      <Page>
        <PageEntete titre="Modèles de courrier">
          <VueSupprimesToggle
            showDeleted={supprimes}
            onShowDeletedChange={setSupprimes}
            label="Courriers à afficher"
          />
        </PageEntete>
        <p className="text-sm text-text-light">
          Remplis depuis le dossier du patient. Le destinataire et les copies se
          choisissent dans le courrier, parmi les correspondants.
        </p>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-4">
          <nav className="flex flex-col gap-1 overflow-y-auto">
            {templates.map((t) => (
              <div
                key={t.id}
                className={cn(
                  'flex items-center gap-2 rounded-md px-3 py-2',
                  t.id === selected?.id && 'bg-primary/5',
                )}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="text-sm font-medium truncate">{t.name}</div>
                  {t.description && (
                    <div className="text-xs text-text-light truncate">
                      {t.description}
                    </div>
                  )}
                </button>
                {supprimes && (
                  <RestoreButton
                    onClick={() =>
                      updateTemplate.mutate({ id: t.id, archived: false })
                    }
                  />
                )}
              </div>
            ))}
            {!supprimes && (
              <Button
                variant="ghost"
                className="justify-start"
                onClick={() =>
                  createTemplate.mutate(
                    { name: 'Nouveau modèle', body: '' },
                    { onSuccess: (t) => setSelectedId(t.id) },
                  )
                }
              >
                <Plus className="w-4 h-4" />
                Nouveau modèle
              </Button>
            )}
          </nav>

          {selected && !supprimes ? (
            <EditeurDeCourrier
              key={selected.id}
              modele={selected}
              enCours={updateTemplate.isPending}
              onEnregistrer={(patch) =>
                updateTemplate.mutate({ id: selected.id, ...patch })
              }
              onSupprimer={() => {
                updateTemplate.mutate({ id: selected.id, archived: true })
                setSelectedId(null)
              }}
            />
          ) : (
            <p className="text-sm text-text-light">
              {supprimes ? 'Aucun courrier supprimé.' : 'Aucun modèle.'}
            </p>
          )}
        </div>
      </Page>
    </DashboardLayout>
  )
}

// Aperçu : chaque champ devient une pastille avec son libellé ; la clé est la position dans le texte.
function Apercu({ body }: { body: string }) {
  let position = 0
  const morceaux = body.split(/(\{\{\s*[a-z.]+\s*\}\})/g).map((texte) => {
    const morceau = { texte, position }
    position += texte.length
    return morceau
  })
  return (
    <div className="whitespace-pre-wrap text-sm leading-relaxed border border-border rounded-md p-4 bg-white min-h-80">
      {morceaux.map(({ texte, position: p }) => {
        const cle = texte.match(/^\{\{\s*([a-z.]+)\s*\}\}$/)?.[1]
        return cle ? (
          <span
            key={p}
            className="rounded bg-purple-100 text-purple-800 px-1 text-xs"
          >
            {LIBELLE_CHAMP[cle] ?? cle}
          </span>
        ) : (
          <Fragment key={p}>{texte}</Fragment>
        )
      })}
    </div>
  )
}

function EditeurDeCourrier({
  modele,
  enCours,
  onEnregistrer,
  onSupprimer,
}: {
  modele: LetterTemplate
  enCours: boolean
  onEnregistrer: (
    patch: Pick<LetterTemplate, 'name' | 'description' | 'body'>,
  ) => void
  onSupprimer: () => void
}) {
  const [name, setName] = useState(modele.name)
  const [description, setDescription] = useState(modele.description ?? '')
  const [body, setBody] = useState(modele.body)
  const [vue, setVue] = useState<'texte' | 'apercu'>('texte')
  const zone = useRef<HTMLTextAreaElement>(null)

  const inserer = (cle: string) => {
    const el = zone.current
    const debut = el?.selectionStart ?? body.length
    const fin = el?.selectionEnd ?? body.length
    const champ = `{{${cle}}}`
    setBody(body.slice(0, debut) + champ + body.slice(fin))
    setVue('texte')
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(debut + champ.length, debut + champ.length)
    })
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_200px] gap-4 min-h-0 overflow-y-auto">
      <section className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="courrier-nom">Nom</Label>
            <Input
              id="courrier-nom"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="courrier-description">Usage</Label>
            <Input
              id="courrier-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <ToggleGroup
          aria-label="Affichage du courrier"
          value={vue}
          onValueChange={(v) => v && setVue(v as 'texte' | 'apercu')}
          className="self-start"
        >
          <ToggleGroupItem value="texte">Texte</ToggleGroupItem>
          <ToggleGroupItem value="apercu">Aperçu</ToggleGroupItem>
        </ToggleGroup>
        {vue === 'texte' ? (
          <TextArea
            ref={zone}
            aria-label="Texte du courrier"
            rows={18}
            className="h-auto font-mono text-xs"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        ) : (
          <Apercu body={body} />
        )}
        <div className="flex justify-between gap-2">
          <Button
            variant="destructive-outline"
            size="sm"
            className="border-red-200 bg-red-50 hover:bg-red-100"
            onClick={onSupprimer}
          >
            <Trash2 aria-hidden className="size-4" />
            Supprimer
          </Button>
          <Button
            size="sm"
            disabled={!name.trim()}
            isLoading={enCours}
            onClick={() =>
              onEnregistrer({
                name: name.trim(),
                description: description.trim() || null,
                body,
              })
            }
          >
            Enregistrer
          </Button>
        </div>
      </section>

      <aside className="flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-semibold">Champs de fusion</h2>
          <p className="text-xs text-text-light">
            Remplis à la génération. Un clic l'insère au curseur.
          </p>
        </div>
        {CHAMPS_DE_FUSION.map((g) => (
          <div key={g.groupe} className="flex flex-col gap-1">
            <span className="text-xs font-medium text-text-light">
              {g.groupe}
            </span>
            <div className="flex flex-wrap gap-1">
              {g.champs.map((c) => (
                <button
                  key={c.cle}
                  type="button"
                  onClick={() => inserer(c.cle)}
                  className="rounded bg-purple-100 text-purple-800 px-1.5 py-0.5 text-xs cursor-pointer hover:bg-purple-200"
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </aside>
    </div>
  )
}
