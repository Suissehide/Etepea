import { createFileRoute, useNavigate } from '@tanstack/react-router'
import dayjs from 'dayjs'
import { Plus } from 'lucide-react'
import { useState } from 'react'

import DashboardLayout from '@/components/dashboard.layout.tsx'
import { RestoreButton } from '@/components/settings/iconButton.tsx'
import { Tag } from '@/components/settings/tag.tsx'
import { VueSupprimesToggle } from '@/components/settings/vueSupprimesToggle.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Page, PageEntete } from '@/components/ui/page.tsx'
import { contenuDe } from '@/constants/diagnosticQuestion.constant.ts'
import {
  useDiagnosticPresetMutations,
  useDiagnosticPresetsQuery,
} from '@/queries/useDiagnosticEducatif.ts'

// Garde : le layout super-admin rend `notFound()` à un compte sans le drapeau.
export const Route = createFileRoute(
  '/_authenticated/super-admin/diagnostic-presets/',
)({
  component: SuperAdminDiagnosticPresets,
})

function SuperAdminDiagnosticPresets() {
  const navigate = useNavigate()
  const [supprimes, setSupprimes] = useState(false)
  const { presets, isPending } = useDiagnosticPresetsQuery(supprimes)
  const { createPreset, updatePreset } = useDiagnosticPresetMutations()

  const ouvrir = (presetId: string) =>
    navigate({
      to: '/super-admin/diagnostic-presets/$presetId',
      params: { presetId },
    })

  return (
    <DashboardLayout>
      <Page>
        <PageEntete titre="Diagnostics éducatifs">
          <div className="flex items-center gap-3">
            <VueSupprimesToggle
              showDeleted={supprimes}
              onShowDeletedChange={setSupprimes}
              label="Modèles à afficher"
            />
            {!supprimes && (
              <Button
                onClick={() =>
                  createPreset.mutate(
                    { name: 'Nouveau modèle' },
                    { onSuccess: (p) => ouvrir(p.id) },
                  )
                }
              >
                <Plus className="w-4 h-4" />
                Nouveau modèle
              </Button>
            )}
          </div>
        </PageEntete>

        <p className="text-sm text-text-light">
          Les modèles publiés sont proposés à tous les services, qui en font une
          copie. Une copie déjà faite ne change pas quand le modèle change ici ;
          le service voit seulement que la bibliothèque a été mise à jour.
        </p>

        {!isPending && presets.length === 0 && (
          <p className="text-sm text-text-light">
            {supprimes ? 'Aucun modèle supprimé.' : 'Aucun modèle.'}
          </p>
        )}

        {presets.length > 0 && (
          <table className="w-full text-sm bg-white border border-border rounded-lg">
            <thead className="text-left text-text-light">
              <tr>
                <th className="p-3 font-medium">Modèle</th>
                <th className="p-3 font-medium">État</th>
                <th className="p-3 font-medium">Contenu</th>
                <th className="p-3 font-medium">Modifié</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {presets.map((p) => (
                <tr key={p.id} className="border-t border-border">
                  <td className="p-3 font-medium">{p.name}</td>
                  <td className="p-3">
                    {p.publishedAt ? (
                      <Tag variant="primary">Publié</Tag>
                    ) : (
                      <Tag>Brouillon</Tag>
                    )}
                  </td>
                  <td className="p-3 text-text-light">
                    {contenuDe(p.sections)}
                  </td>
                  <td className="p-3 text-text-light">
                    {dayjs(p.updatedAt).format('DD/MM/YYYY')}
                  </td>
                  <td className="p-3">
                    <div className="flex justify-end gap-2">
                      {supprimes ? (
                        <RestoreButton
                          onClick={() =>
                            updatePreset.mutate({ id: p.id, archived: false })
                          }
                        />
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => ouvrir(p.id)}
                          >
                            Ouvrir
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              createPreset.mutate(
                                { name: `${p.name} (copie)`, sourceId: p.id },
                                { onSuccess: (c) => ouvrir(c.id) },
                              )
                            }
                          >
                            Dupliquer
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              updatePreset.mutate({
                                id: p.id,
                                published: !p.publishedAt,
                              })
                            }
                          >
                            {p.publishedAt ? 'Dépublier' : 'Publier'}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              updatePreset.mutate({ id: p.id, archived: true })
                            }
                          >
                            Supprimer
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Page>
    </DashboardLayout>
  )
}
