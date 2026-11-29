import { withForm } from '../../../../hooks/formConfig.tsx'
import { patientServiceFileFormOpts } from './form.patient.ts'

// Soignant référent et notes du dossier de ce service, affichés dans « Informations générales ».
export const ReferentNotesFields = withForm({
  ...patientServiceFileFormOpts,
  render: ({ form }) => (
    <div className="h-fit flex-1 flex flex-col gap-2">
      <div className="flex items-center gap-2 mt-2">
        <h4 className="relative text-sm font-semibold">
          Suivi dans ce service
        </h4>
        <div className="mt-1 ml-1 flex-1 border-t border-border" />
      </div>
      <div className="mt-2 bg-input rounded-lg p-6 flex flex-col gap-3">
        <form.AppField name="referringCaregiver">
          {(field) => <field.Input label="Soignant référent" />}
        </form.AppField>
        <form.AppField name="notes">
          {(field) => <field.TextArea label="Notes" />}
        </form.AppField>
      </div>
    </div>
  ),
})
