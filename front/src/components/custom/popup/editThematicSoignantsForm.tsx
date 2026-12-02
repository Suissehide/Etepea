import { useStore } from '@tanstack/react-form'
import { Check, Pencil, X } from 'lucide-react'
import type React from 'react'
import { useEffect, useMemo, useState } from 'react'

import { SLOT_DURATION_OPTIONS } from '../../../constants/slot.constant.ts'
import {
  INTERNAL_HELP,
  NO_THEMATIC_ROLE,
  PDF_NOTICE_HELP,
  THEMATIC_ROLE_OPTIONS,
  type ThematicRole,
} from '../../../constants/thematic.constant.ts'
import { useAppForm } from '../../../hooks/formConfig.tsx'
import { useSubThematicQueries } from '../../../queries/useSubThematic.ts'
import { useThematicMutations } from '../../../queries/useThematic.ts'
import type {
  SubThematic,
  Thematic,
  UpdateThematicParams,
} from '../../../types/thematic.ts'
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
import { ThematicRoleHelp } from '../thematicRoleHelp.tsx'

type ThematicFormValues = {
  name: string
  duration: number
  pdfNotice: string
  role: string
  internal: boolean
  soignantIDs: string[]
  subThematicIDs: string[]
}

const memesIds = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id))

const linkedIDs = (list: SubThematic[] | undefined, thematicId: string) =>
  (list ?? [])
    .filter((s) => s.thematics.some((t) => t.id === thematicId))
    .map((s) => s.id)

// Seuls les champs reellement modifies partent dans le PATCH.
function buildThematicPatch(
  thematic: Thematic,
  value: ThematicFormValues,
  currentSubIDs: string[],
  archivedSubIDs: string[],
): Omit<UpdateThematicParams, 'id'> {
  const patch: Omit<UpdateThematicParams, 'id'> = {}
  const duration = Number(value.duration)
  // Une consigne vide vaut « pas de consigne » : on stocke null plutot qu'une
  // chaine vide pour que le PDF n'ait qu'un cas a tester.
  const pdfNotice = value.pdfNotice.trim() || null
  const role =
    value.role === NO_THEMATIC_ROLE ? null : (value.role as ThematicRole)
  const currentSoignantIDs = thematic.soignants.map((s) => s.id)

  if (value.name !== thematic.name) {
    patch.name = value.name
  }
  if (duration !== thematic.duration) {
    patch.duration = duration
  }
  if (pdfNotice !== (thematic.pdfNotice ?? null)) {
    patch.pdfNotice = pdfNotice
  }
  if (role !== (thematic.role ?? null)) {
    patch.role = role
  }
  if (value.internal !== (thematic.internal ?? false)) {
    patch.internal = value.internal
  }
  if (!memesIds(value.soignantIDs, currentSoignantIDs)) {
    patch.soignantIDs = value.soignantIDs
  }
  const subIDs = value.internal ? [] : value.subThematicIDs
  if (!memesIds(subIDs, currentSubIDs)) {
    // Le back remplace tous les liens : ceux des sous-thématiques supprimées sont renvoyés tels quels.
    patch.subThematicIDs = [...subIDs, ...archivedSubIDs]
  }

  return patch
}

interface EditThematicSoignantsFormProps {
  thematic: Thematic
  soignantOptions: { value: string; label: string }[]
  trigger?: React.ReactNode
}

function EditThematicSoignantsForm({
  thematic,
  soignantOptions,
  trigger,
}: EditThematicSoignantsFormProps) {
  const [open, setOpen] = useState(false)
  const { updateThematic } = useThematicMutations()
  const { subThematics } = useSubThematicQueries()
  const { subThematics: archivedSubThematics } = useSubThematicQueries(true)

  const currentSubIDs = useMemo(
    () => linkedIDs(subThematics, thematic.id),
    [subThematics, thematic.id],
  )
  const archivedSubIDs = useMemo(
    () => linkedIDs(archivedSubThematics, thematic.id),
    [archivedSubThematics, thematic.id],
  )
  const subThematicOptions = useMemo(
    () =>
      [...(subThematics ?? [])]
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
        .map((s) => ({ value: s.id, label: `${s.name} (${s.duration} min)` })),
    [subThematics],
  )

  const form = useAppForm({
    defaultValues: {
      name: thematic.name,
      duration: thematic.duration ?? 15,
      pdfNotice: thematic.pdfNotice ?? '',
      role: thematic.role ?? NO_THEMATIC_ROLE,
      internal: thematic.internal ?? false,
      soignantIDs: thematic.soignants.map((s) => s.id),
      subThematicIDs: currentSubIDs,
    },
    onSubmit: ({ value }) => {
      const patch = buildThematicPatch(
        thematic,
        value,
        currentSubIDs,
        archivedSubIDs,
      )

      if (Object.keys(patch).length === 0) {
        setOpen(false)
        return
      }
      updateThematic.mutate(
        { id: thematic.id, ...patch },
        { onSuccess: () => setOpen(false) },
      )
    },
  })

  const internal = useStore(form.store, (state) => state.values.internal)

  useEffect(() => {
    if (open) {
      form.reset({
        name: thematic.name,
        duration: thematic.duration ?? 15,
        pdfNotice: thematic.pdfNotice ?? '',
        role: thematic.role ?? NO_THEMATIC_ROLE,
        internal: thematic.internal ?? false,
        soignantIDs: thematic.soignants.map((s) => s.id),
        subThematicIDs: currentSubIDs,
      })
    }
  }, [open, thematic, form, currentSubIDs])

  return (
    <Popup modal={true} open={open} onOpenChange={setOpen}>
      <PopupTrigger asChild>
        {trigger ?? (
          <Button
            variant="outline"
            size="icon"
            onClick={() => setOpen(true)}
            title="Modifier la thématique"
          >
            <Pencil className="w-4 h-4" />
          </Button>
        )}
      </PopupTrigger>

      <PopupContent>
        <PopupHeader>
          <PopupTitle className="font-bold text-xl">
            Modifier la thématique
          </PopupTitle>
        </PopupHeader>

        <PopupBody>
          <div className="space-y-4">
            <form.AppField
              name="name"
              validators={{
                onSubmit: ({ value }) =>
                  value ? undefined : 'Le nom est nécessaire',
              }}
            >
              {(field) => <field.Input label="Nom" />}
            </form.AppField>

            <form.AppField name="duration">
              {(field) => (
                <field.Select
                  options={SLOT_DURATION_OPTIONS}
                  label="Durée par défaut"
                />
              )}
            </form.AppField>

            <form.AppField name="soignantIDs">
              {(field) => (
                <field.MultiSelect
                  label="Soignants"
                  options={soignantOptions}
                  placeholder="Sélectionner des soignants"
                />
              )}
            </form.AppField>

            {!internal && (
              <form.AppField name="subThematicIDs">
                {(field) => (
                  <field.MultiSelect
                    label="Sous-thématiques"
                    options={subThematicOptions}
                    placeholder="Sélectionner des sous-thématiques"
                  />
                )}
              </form.AppField>
            )}

            <form.AppField name="role">
              {(field) => (
                <field.Select
                  options={THEMATIC_ROLE_OPTIONS}
                  label="Rôle dans les indicateurs"
                  hint={<ThematicRoleHelp />}
                  clearable={false}
                />
              )}
            </form.AppField>

            <form.AppField name="internal">
              {(field) => (
                <field.Checkbox
                  label="Interne, sans patient"
                  description={INTERNAL_HELP}
                />
              )}
            </form.AppField>

            <form.AppField name="pdfNotice">
              {(field) => (
                <field.TextArea
                  label="Consigne affichée dans le programme PDF"
                  description={PDF_NOTICE_HELP}
                />
              )}
            </form.AppField>
          </div>
        </PopupBody>

        <PopupFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            <X className="w-4 h-4" />
            Annuler
          </Button>
          <Button
            variant="default"
            isLoading={updateThematic.isPending}
            onClick={() => form.handleSubmit()}
          >
            <Check className="w-4 h-4" />
            Enregistrer
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}

export default EditThematicSoignantsForm
