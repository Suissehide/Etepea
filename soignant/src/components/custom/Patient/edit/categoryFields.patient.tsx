import { cn } from '@etepea/ui/cn'
import {
  Bookmark,
  LayoutList,
  LayoutTemplate,
  Route as RouteIcon,
  User,
} from 'lucide-react'

import { withForm } from '../../../../hooks/formConfig.tsx'
import { useCan } from '../../../../hooks/useCan.ts'
import type {
  ServiceField,
  ServiceFieldCategory,
} from '../../../../types/serviceField.ts'
import {
  BUILT_IN_FIELD_LABELS,
  categoryItems,
  pleineLargeur,
  SERVICE_FILE_BUILT_INS,
} from '../../../../utils/builtInFields.ts'
import { patientServiceFileFormOpts } from './form.patient.ts'

const BOOLEAN_OPTIONS = [
  { value: 'true', label: 'Oui' },
  { value: 'false', label: 'Non' },
]

// Choix actifs, plus les valeurs déjà saisies qui ne le sont plus (choix archivé ou inconnu).
const choiceOptions = (field: ServiceField, current: unknown) => {
  const active = field.choices.filter((c) => !c.archived)
  const values = Array.isArray(current) ? current : [current]
  const stale = values
    .filter(
      (v): v is string =>
        typeof v === 'string' && v !== '' && !active.some((c) => c.key === v),
    )
    .map((v) => ({
      value: v,
      label: `${field.choices.find((c) => c.key === v)?.label ?? v} (supprimé)`,
    }))
  return [...active.map((c) => ({ value: c.key, label: c.label })), ...stale]
}

const estVide = (v: unknown) =>
  v === null ||
  v === undefined ||
  (typeof v === 'string' && v.trim() === '') ||
  (Array.isArray(v) && v.length === 0)

// Champ obligatoire (Réglages › Fiche patient) : vide, la fiche ne s'enregistre pas.
export const MESSAGE_OBLIGATOIRE = 'Ce champ est obligatoire'
const validateurs = (f: ServiceField) =>
  f.required
    ? {
        onSubmit: ({ value }: { value: unknown }) =>
          estVide(value) ? MESSAGE_OBLIGATOIRE : undefined,
      }
    : undefined

const libelleDe = (f: ServiceField, texte = f.label) =>
  f.required ? `${texte} *` : texte

const CATEGORY_ICONS = {
  identity: LayoutTemplate,
  profile: User,
  entryDate: RouteIcon,
  exitDate: Bookmark,
}

export const categoryIcon = ({ dateField, builtIn }: ServiceFieldCategory) => {
  const kind = dateField ?? builtIn
  return kind ? CATEGORY_ICONS[kind] : LayoutList
}

const NO_CATEGORY: ServiceFieldCategory = {
  id: '',
  label: '',
  order: 0,
  dateField: null,
  builtIn: null,
  builtInOrder: null,
  archived: false,
}

// Un onglet de la fiche : ses champs natifs (dates comprises) et configurables, dans l'ordre réglé.
// Les champs natifs de `Patient` sont rendus par l'appelant (autre formulaire) ; ceux du sous-dossier attendent sa lecture.
export const CategoryFields = withForm({
  ...patientServiceFileFormOpts,
  props: { category: NO_CATEGORY, fields: [] } as {
    category: ServiceFieldCategory
    fields: ServiceField[]
    serviceFileReady?: boolean
    renderPatientField?: (key: string) => React.ReactNode
    note?: React.ReactNode
    // Champs natifs à ne pas rendre ici (la popup de création écarte la date de sortie).
    omit?: readonly string[]
  },
  render: function Render({
    form,
    category,
    fields,
    serviceFileReady = true,
    renderPatientField = () => null,
    note,
    omit = [],
  }) {
    const canReadClinical = useCan('clinical:read')
    const items = categoryItems(category, fields).filter(({ id, field: f }) =>
      f ? !f.archived && (canReadClinical || !f.clinical) : !omit.includes(id),
    )

    const renderBuiltIn = (key: string) => {
      if (!SERVICE_FILE_BUILT_INS.has(key)) {
        return renderPatientField(key)
      }
      if (!serviceFileReady) {
        return null
      }
      switch (key) {
        case 'notes':
          return (
            <form.AppField name="notes">
              {(field) => (
                <field.TextArea label={BUILT_IN_FIELD_LABELS.notes} />
              )}
            </form.AppField>
          )
        case 'entryDate':
          return (
            <form.AppField name="entryDate">
              {(field) => (
                <field.DatePicker label={BUILT_IN_FIELD_LABELS.entryDate} />
              )}
            </form.AppField>
          )
        case 'exitDate':
          return (
            <form.AppField name="exitDate">
              {(field) => (
                <field.DatePicker label={BUILT_IN_FIELD_LABELS.exitDate} />
              )}
            </form.AppField>
          )
        default:
          return (
            <form.AppField name="referringCaregiver">
              {(field) => (
                <field.Input label={BUILT_IN_FIELD_LABELS.referringCaregiver} />
              )}
            </form.AppField>
          )
      }
    }

    const renderField = (f: ServiceField) => (
      <form.AppField name={`fields.${f.key}`} validators={validateurs(f)}>
        {(field) => {
          const label = libelleDe(f)
          switch (f.type) {
            case 'text':
              return <field.Input label={label} />
            case 'longtext':
              return <field.TextArea label={label} />
            case 'number':
              return (
                <field.Number
                  label={libelleDe(
                    f,
                    f.unit ? `${f.label} (${f.unit})` : f.label,
                  )}
                />
              )
            case 'date':
              return <field.DatePicker label={label} />
            case 'choice':
              return (
                <field.Select
                  label={label}
                  options={choiceOptions(f, field.state.value)}
                />
              )
            case 'multichoice':
              return (
                <field.MultiSelect
                  label={label}
                  options={choiceOptions(f, field.state.value)}
                />
              )
            case 'boolean':
              return (
                <field.Select
                  label={label}
                  options={BOOLEAN_OPTIONS}
                  clearable
                />
              )
          }
        }}
      </form.AppField>
    )

    return (
      <div
        data-category={category.id}
        className="@container h-fit flex-1 flex flex-col gap-2"
      >
        <div className="flex items-center gap-2 mt-2">
          <h4 className="relative text-sm font-semibold">{category.label}</h4>
          <div className="mt-1 ml-1 flex-1 border-t border-border" />
        </div>
        {note}
        {/* Deux champs « demi » de suite se partagent la ligne ; étroit, tout repasse en pleine largeur. */}
        <div className="mt-2 bg-input rounded-lg p-6 grid grid-cols-1 @2xl:grid-cols-2 gap-3">
          {items.map((item) => (
            <div
              key={item.id}
              data-field={item.id}
              className={cn(
                'min-w-0 empty:hidden',
                pleineLargeur(category, item) && '@2xl:col-span-2',
              )}
            >
              {item.field
                ? serviceFileReady && renderField(item.field)
                : renderBuiltIn(item.id)}
            </div>
          ))}
        </div>
      </div>
    )
  },
})
