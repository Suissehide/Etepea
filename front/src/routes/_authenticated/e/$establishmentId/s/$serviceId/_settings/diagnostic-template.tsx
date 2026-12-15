import { createFileRoute, redirect } from '@tanstack/react-router'
import dayjs from 'dayjs'
import { ArrowLeft, Plus } from 'lucide-react'
import { useState } from 'react'

import { ModeleEditor } from '@/components/custom/DiagnosticEducatif/modeleEditor.tsx'
import { ConfirmDeleteForm } from '@/components/custom/popup/confirmDeleteForm.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { RestoreButton } from '@/components/settings/iconButton.tsx'
import { Tag } from '@/components/settings/tag.tsx'
import { VueSupprimesToggle } from '@/components/settings/vueSupprimesToggle.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Page, PageEntete } from '@/components/ui/page.tsx'
import { contenuDe } from '@/constants/diagnosticQuestion.constant.ts'
import { can } from '@/hooks/useCan.ts'
import {
  useDiagnosticAnswerCountsQuery,
  useDiagnosticLibraryQuery,
  useDiagnosticTemplateMutations,
  useDiagnosticTemplatesQuery,
} from '@/queries/useDiagnosticEducatif.ts'
import { useDiagnosticTemplateStore } from '@/store/useDiagnosticTemplateStore.ts'
import type {
  DiagnosticEducatifPreset,
  DiagnosticEducatifTemplate,
  DiagnosticSection,
} from '@/types/diagnosticEducatif.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'

export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/_settings/diagnostic-template',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'diagnostic-templates:write')) {
      throw redirect({
        to: '/e/$establishmentId/s/$serviceId/agenda',
        params,
      })
    }
  },
  component: DiagnosticTemplateSettings,
})

const sansRetirees = (sections: DiagnosticSection[]) =>
  sections
    .filter((s) => !s.archivedAt)
    .map((s) => ({ ...s, questions: s.questions.filter((q) => !q.archivedAt) }))

function DiagnosticTemplateSettings() {
  const { selectedId, setSelectedId } = useDiagnosticTemplateStore()
  const [apercu, setApercu] = useState<DiagnosticEducatifPreset | null>(null)
  const { templates } = useDiagnosticTemplatesQuery()

  const ouvert = templates?.find((t) => t.id === selectedId)

  return (
    <DashboardLayout>
      <Page>
        {ouvert ? (
          <EditeurDuModele
            template={ouvert}
            onFermer={() => setSelectedId(null)}
          />
        ) : apercu ? (
          <ModeleEditor
            readOnly
            sections={apercu.sections}
            answerCounts={{}}
            onSave={async () => null}
            header={
              <EnteteRetour
                titre={`Aperçu : ${apercu.name}`}
                onRetour={() => setApercu(null)}
              />
            }
          />
        ) : (
          <ListeDesModeles onApercu={setApercu} />
        )}
      </Page>
    </DashboardLayout>
  )
}

function EnteteRetour({
  titre,
  onRetour,
  children,
}: {
  titre: string
  onRetour: () => void
  children?: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" onClick={onRetour}>
        <ArrowLeft className="w-3.5 h-3.5" />
        Modèles
      </Button>
      {children ?? <h1 className="text-lg font-semibold">{titre}</h1>}
    </div>
  )
}

function EditeurDuModele({
  template,
  onFermer,
}: {
  template: DiagnosticEducatifTemplate
  onFermer: () => void
}) {
  const { updateTemplate } = useDiagnosticTemplateMutations()
  const counts = useDiagnosticAnswerCountsQuery(template.id)
  const [nom, setNom] = useState(template.name)

  return (
    <ModeleEditor
      sections={template.sections}
      answerCounts={counts}
      saving={updateTemplate.isPending}
      onSave={(sections) =>
        updateTemplate.mutateAsync({ id: template.id, sections })
      }
      header={
        <EnteteRetour titre={template.name} onRetour={onFermer}>
          <Input
            aria-label="Nom du modèle"
            className="w-72 font-medium"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            onBlur={() =>
              nom.trim() &&
              nom !== template.name &&
              updateTemplate.mutate({ id: template.id, name: nom.trim() })
            }
          />
          {template.isDefault && <Tag variant="primary">Par défaut</Tag>}
        </EnteteRetour>
      }
    />
  )
}

function ListeDesModeles({
  onApercu,
}: {
  onApercu: (preset: DiagnosticEducatifPreset) => void
}) {
  const [supprimes, setSupprimes] = useState(false)
  const [aSupprimer, setASupprimer] = useState<string | null>(null)
  const { templates } = useDiagnosticTemplatesQuery(supprimes)
  const { library } = useDiagnosticLibraryQuery()
  const { setSelectedId } = useDiagnosticTemplateStore()
  const { createTemplate, updateTemplate, archiveTemplate, restoreTemplate } =
    useDiagnosticTemplateMutations()

  const ouvrirApres = (created: DiagnosticEducatifTemplate) =>
    setSelectedId(created.id)

  return (
    <div className="flex flex-col gap-6 overflow-y-auto">
      <PageEntete titre="Diagnostic éducatif">
        <div className="flex items-center gap-3">
          <VueSupprimesToggle
            showDeleted={supprimes}
            onShowDeletedChange={setSupprimes}
            label="Modèles à afficher"
          />
          {!supprimes && (
            <Button
              onClick={() =>
                createTemplate.mutate(
                  { name: 'Nouveau modèle' },
                  { onSuccess: ouvrirApres },
                )
              }
            >
              <Plus className="w-4 h-4" />
              Nouveau modèle
            </Button>
          )}
        </div>
      </PageEntete>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Modèles du service</h2>
        {templates?.length === 0 && (
          <p className="text-sm text-text-light">
            {supprimes
              ? 'Aucun modèle supprimé.'
              : 'Nouveau modèle vide, ou à partir de la bibliothèque.'}
          </p>
        )}
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {templates?.map((t) => (
            <li
              key={t.id}
              className="bg-white border border-border rounded-lg p-4 flex flex-col gap-2"
            >
              <div className="flex items-center gap-2">
                <span className="font-medium truncate">{t.name}</span>
                {t.isDefault && <Tag variant="primary">Par défaut</Tag>}
              </div>
              <p className="text-xs text-text-light">
                {contenuDe(t.sections)} · modifié le{' '}
                {dayjs(t.updatedAt).format('DD/MM/YYYY')}
              </p>
              {t.presetId && (
                <p className="text-xs text-text-light">
                  Copié de la bibliothèque
                  {t.presetUpdatedAt &&
                    t.presetCopiedAt &&
                    dayjs(t.presetUpdatedAt).isAfter(t.presetCopiedAt) &&
                    `. Bibliothèque mise à jour le ${dayjs(t.presetUpdatedAt).format('DD/MM/YYYY')}`}
                </p>
              )}
              <div className="flex flex-wrap gap-2 mt-auto pt-2">
                {supprimes ? (
                  <RestoreButton onClick={() => restoreTemplate.mutate(t.id)} />
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedId(t.id)}
                    >
                      Ouvrir
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        createTemplate.mutate(
                          {
                            name: `${t.name} (copie)`,
                            description: t.description,
                            sections: sansRetirees(t.sections),
                          },
                          { onSuccess: ouvrirApres },
                        )
                      }
                    >
                      Dupliquer
                    </Button>
                    {!t.isDefault && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateTemplate.mutate({ id: t.id, isDefault: true })
                        }
                      >
                        Par défaut
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setASupprimer(t.id)}
                    >
                      Supprimer
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {!supprimes && library.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold">Bibliothèque Etepea</h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {library.map((p) => (
              <li
                key={p.id}
                className="bg-white border border-dashed border-border rounded-lg p-4 flex flex-col gap-2"
              >
                <span className="font-medium">{p.name}</span>
                {p.description && (
                  <p className="text-sm text-text-light">{p.description}</p>
                )}
                <p className="text-xs text-text-light">
                  {contenuDe(p.sections)}
                </p>
                <div className="flex gap-2 mt-auto pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onApercu(p)}
                  >
                    Aperçu
                  </Button>
                  <Button
                    size="sm"
                    onClick={() =>
                      createTemplate.mutate(
                        { name: p.name, presetId: p.id },
                        { onSuccess: ouvrirApres },
                      )
                    }
                  >
                    Utiliser
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ConfirmDeleteForm
        open={!!aSupprimer}
        setOpen={(open) => !open && setASupprimer(null)}
        onConfirm={() => {
          if (aSupprimer) {
            archiveTemplate.mutate(aSupprimer)
          }
          setASupprimer(null)
        }}
        title="Supprimer le modèle"
        description="Il n'est plus proposé pour un nouveau diagnostic. Les diagnostics déjà remplis le conservent, et il se restaure depuis « Supprimés »."
      />
    </div>
  )
}
