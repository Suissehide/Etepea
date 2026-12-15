import { BriefcaseMedical, Check, X } from 'lucide-react'
import type React from 'react'
import { useState } from 'react'

import { contenuDe } from '../../../constants/diagnosticQuestion.constant.ts'
import { useAppForm } from '../../../hooks/formConfig.tsx'
import {
  useDiagnosticMutations,
  useDiagnosticTemplatesQuery,
} from '../../../queries/useDiagnosticEducatif.ts'
import { useDiagnosticStore } from '../../../store/useDiagnosticStore.ts'
import { Button } from '../../ui/button.tsx'
import {
  Popup,
  PopupBody,
  PopupContent,
  PopupFooter,
  PopupHeader,
  PopupTitle,
  PopupTrigger,
} from '../../ui/popup.tsx'

interface Props {
  patientId: string
  trigger?: React.ReactNode
}

function AddDiagnosticForm({ patientId, trigger }: Props) {
  const [open, setOpen] = useState(false)
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    null,
  )
  const { templates } = useDiagnosticTemplatesQuery()
  const parDefaut =
    templates?.find((t) => t.isDefault)?.id ?? templates?.[0]?.id ?? null
  const choisi = selectedTemplateId ?? parDefaut
  const { createDiagnostic } = useDiagnosticMutations(patientId)
  const { setSelectedId } = useDiagnosticStore()

  const form = useAppForm({
    defaultValues: { title: '' },
    onSubmit: ({ value }) => {
      createDiagnostic.mutate(
        {
          patientId,
          templateId: choisi ?? '',
          title: value.title || templates?.find((t) => t.id === choisi)?.name,
        },
        {
          onSuccess: (created) => {
            setSelectedId(created.id)
            setSelectedTemplateId(null)
            form.reset()
            setOpen(false)
          },
        },
      )
    },
  })

  return (
    <Popup
      modal={true}
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) {
          setSelectedTemplateId(null)
          form.reset()
        }
      }}
    >
      <PopupTrigger asChild>
        {trigger ?? (
          <Button variant="gradient" size="sm">
            Nouveau diagnostic
          </Button>
        )}
      </PopupTrigger>

      <PopupContent>
        <PopupHeader>
          <PopupTitle>Nouveau diagnostic éducatif</PopupTitle>
        </PopupHeader>

        <PopupBody>
          <p className="text-sm text-text-light mb-3">
            Choisissez le modèle du diagnostic. Ses questions se modifient dans
            Réglages, Diagnostic éducatif.
          </p>

          <div className="p-4 bg-input rounded-xl">
            {templates?.length === 0 && (
              <p className="text-sm text-text-light">
                Aucun modèle dans ce service : créez-en un dans Réglages,
                Diagnostic éducatif.
              </p>
            )}
            <ul className="flex flex-col gap-2 max-h-48 overflow-y-auto">
              {templates?.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTemplateId(t.id)
                      form.setFieldValue('title', t.name)
                    }}
                    className={`cursor-pointer bg-background w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                      choisi === t.id
                        ? 'border-primary bg-primary/10'
                        : 'border-border hover:bg-card'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <BriefcaseMedical
                        className={`w-4 h-4 ${choisi === t.id ? 'text-primary' : 'text-text-light'}`}
                      />
                      <span
                        className={`text-sm font-medium ${choisi === t.id ? 'text-primary' : 'text-text-dark'}`}
                      >
                        {t.name}
                      </span>
                    </div>
                    <p className="text-xs text-text-light mt-0.5 pl-6">
                      {contenuDe(t.sections)}
                      {t.isDefault && ' · par défaut'}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <form.AppField name="title">
            {(field) => (
              <field.Input
                label="Titre"
                placeholder="Sans titre"
                className="mb-4 mt-4"
              />
            )}
          </form.AppField>
        </PopupBody>

        <PopupFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            <X className="w-4 h-4" />
            Annuler
          </Button>
          <Button
            variant="default"
            onClick={() => form.handleSubmit()}
            disabled={createDiagnostic.isPending || !choisi}
          >
            <Check className="w-4 h-4" />
            Créer
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}

export default AddDiagnosticForm
