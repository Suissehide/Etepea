import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'

import { ModeleEditor } from '@/components/custom/DiagnosticEducatif/modeleEditor.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { Tag } from '@/components/settings/tag.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Page } from '@/components/ui/page.tsx'
import {
  useDiagnosticPresetMutations,
  useDiagnosticPresetQuery,
} from '@/queries/useDiagnosticEducatif.ts'
import type { DiagnosticEducatifPreset } from '@/types/diagnosticEducatif.ts'

// Le même éditeur que les modèles d'un service ; un modèle de la bibliothèque n'a pas de réponses.
export const Route = createFileRoute(
  '/_authenticated/super-admin/diagnostic-presets/$presetId',
)({
  component: SuperAdminDiagnosticPresetEditor,
})

function SuperAdminDiagnosticPresetEditor() {
  const { presetId } = Route.useParams()
  const { preset, isPending } = useDiagnosticPresetQuery(presetId)

  return (
    <DashboardLayout>
      <Page>
        {preset ? (
          <Editeur key={preset.id} preset={preset} />
        ) : (
          !isPending && (
            <p className="text-sm text-text-light">
              Ce modèle n'existe plus, ou vient d'être supprimé.
            </p>
          )
        )}
      </Page>
    </DashboardLayout>
  )
}

function Editeur({ preset }: { preset: DiagnosticEducatifPreset }) {
  const navigate = useNavigate()
  const { updatePreset } = useDiagnosticPresetMutations()
  const [nom, setNom] = useState(preset.name)

  return (
    <ModeleEditor
      sections={preset.sections}
      answerCounts={{}}
      saving={updatePreset.isPending}
      onSave={(sections) =>
        updatePreset.mutateAsync({ id: preset.id, sections })
      }
      header={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate({ to: '/super-admin/diagnostic-presets' })}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Modèles
          </Button>
          <Input
            aria-label="Nom du modèle"
            className="w-72 font-medium"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            onBlur={() =>
              nom.trim() &&
              nom !== preset.name &&
              updatePreset.mutate({ id: preset.id, name: nom.trim() })
            }
          />
          {preset.publishedAt ? (
            <Tag variant="primary">Publié</Tag>
          ) : (
            <Tag>Brouillon</Tag>
          )}
        </div>
      }
    />
  )
}
