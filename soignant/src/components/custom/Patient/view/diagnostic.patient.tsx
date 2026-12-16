import { BriefcaseMedical } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useCan } from '../../../../hooks/useCan.ts'
import {
  useDiagnosticMutations,
  useDiagnosticsByPatientQuery,
  useDiagnosticTemplatesQuery,
} from '../../../../queries/useDiagnosticEducatif.ts'
import { useDiagnosticStore } from '../../../../store/useDiagnosticStore.ts'
import type { Patient } from '../../../../types/patient.ts'
import { DiagnosticForm } from '../../DiagnosticEducatif/diagnostic.form.tsx'

type Props = { patient: Patient }

export default function DiagnosticPatient({ patient }: Props) {
  const { selectedId, setSelectedId } = useDiagnosticStore()
  const canWrite = useCan('clinical:write')
  const [saved, setSaved] = useState<{ id: string; at: Date } | null>(null)

  const { diagnostics } = useDiagnosticsByPatientQuery(patient.id)
  // Un diagnostic garde son modèle même supprimé : on cherche dans les deux listes.
  const { templates } = useDiagnosticTemplatesQuery()
  const { templates: supprimes } = useDiagnosticTemplatesQuery(true)
  const { updateDiagnostic, deleteDiagnostic } = useDiagnosticMutations(
    patient.id,
  )

  const selected = diagnostics?.find((d) => d.id === selectedId) ?? null
  // En arrivant sur la section, le diagnostic le plus récent s'ouvre (la liste est dans le panneau).
  const premier = diagnostics?.[0]?.id
  useEffect(() => {
    if (!selectedId && premier) {
      setSelectedId(premier)
    }
  }, [selectedId, premier, setSelectedId])
  const template = [...(templates ?? []), ...(supprimes ?? [])].find(
    (t) => t.id === selected?.templateId,
  )

  return (
    <div className="flex-1 h-full min-h-0">
      {!selected && (
        <div className="flex flex-col items-center justify-center h-full gap-3 text-text-light">
          <BriefcaseMedical className="h-7 w-7" />
          <p className="text-sm">
            Créez un diagnostic depuis le panneau : « Nouveau diagnostic ».
          </p>
        </div>
      )}

      {selected && (
        <DiagnosticForm
          key={selected.id}
          diagnostic={selected}
          template={template}
          readOnly={!canWrite}
          savedAt={saved?.id === selected.id ? saved.at : null}
          onSave={(patch) =>
            updateDiagnostic.mutate(
              { id: selected.id, patientId: patient.id, ...patch },
              {
                onSuccess: () => setSaved({ id: selected.id, at: new Date() }),
              },
            )
          }
          onDelete={() =>
            deleteDiagnostic.mutate(
              { diagnosticId: selected.id },
              { onSuccess: () => setSelectedId(null) },
            )
          }
        />
      )}
    </div>
  )
}
