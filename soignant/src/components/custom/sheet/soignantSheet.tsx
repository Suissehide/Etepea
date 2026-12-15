import { useStore } from '@tanstack/react-form'
import { useMemo, useState } from 'react'

import { useAppForm } from '../../../hooks/formConfig.tsx'
import { useServiceMemberMutations } from '../../../queries/useServiceMembers.ts'
import { useSoignantMutations } from '../../../queries/useSoignant.ts'
import { useThematicMutations } from '../../../queries/useThematic.ts'
import type { ServiceMember } from '../../../types/serviceMember.ts'
import type { Soignant } from '../../../types/soignant.ts'
import type { Thematic } from '../../../types/thematic.ts'
import { EditSheet } from './editSheet.tsx'

export const nomDuCompte = (member: ServiceMember) => {
  const nom = [member.user.lastName, member.user.firstName]
    .filter(Boolean)
    .join(' ')
  return nom || member.user.email
}

interface SoignantSheetProps {
  soignant: Soignant
  thematics: Thematic[]
  thematicOptions: { value: string; label: string }[]
  members: ServiceMember[]
  // Le rattachement d'un compte passe par `service-members:manage`, pas par `soignants:write`.
  canLinkAccounts: boolean
}

// Monté à chaque ouverture (clé côté page) : un rafraîchissement pendant la saisie n'efface rien.
function SoignantSheet({
  soignant,
  thematics,
  thematicOptions,
  members,
  canLinkAccounts,
}: SoignantSheetProps) {
  const [open, setOpen] = useState(true)
  const { updateThematic } = useThematicMutations()
  const { updateSoignant } = useSoignantMutations()
  const { setSoignants } = useServiceMemberMutations()

  const [currentThematicIDs] = useState(() =>
    thematics
      .filter((t) => t.soignants.some((s) => s.id === soignant.id))
      .map((t) => t.id),
  )
  const [currentAccountIDs] = useState(() =>
    members.filter((m) => m.soignantIds.includes(soignant.id)).map((m) => m.id),
  )

  const accountOptions = useMemo(
    () =>
      [...members]
        .sort((a, b) => nomDuCompte(a).localeCompare(nomDuCompte(b), 'fr'))
        .map((m) => ({ value: m.id, label: nomDuCompte(m) })),
    [members],
  )

  const form = useAppForm({
    defaultValues: {
      name: soignant.name,
      thematicIDs: currentThematicIDs,
      accountIDs: currentAccountIDs,
    },
    onSubmit: async ({ value }) => {
      if (value.name !== soignant.name) {
        updateSoignant.mutate({ id: soignant.id, name: value.name })
      }

      for (const thematic of thematics) {
        const before = currentThematicIDs.includes(thematic.id)
        const after = value.thematicIDs.includes(thematic.id)
        if (before === after) {
          continue
        }
        const others = thematic.soignants
          .map((s) => s.id)
          .filter((id) => id !== soignant.id)
        updateThematic.mutate({
          id: thematic.id,
          soignantIDs: after ? [...others, soignant.id] : others,
        })
      }

      if (canLinkAccounts) {
        const added = value.accountIDs.filter(
          (id) => !currentAccountIDs.includes(id),
        )
        const removed = currentAccountIDs.filter(
          (id) => !value.accountIDs.includes(id),
        )
        // Les autres soignants du membre restent rattachés.
        const autres = (affectationId: string) =>
          (
            members.find((m) => m.id === affectationId)?.soignantIds ?? []
          ).filter((id) => id !== soignant.id)
        try {
          await Promise.all([
            ...added.map((affectationId) =>
              setSoignants.mutateAsync({
                affectationId,
                soignantIds: [...autres(affectationId), soignant.id],
              }),
            ),
            ...removed.map((affectationId) =>
              setSoignants.mutateAsync({
                affectationId,
                soignantIds: autres(affectationId),
              }),
            ),
          ])
        } catch {
          // Déjà signalé par le toast de `useServiceMemberMutations` ; le panneau reste ouvert.
          return
        }
      }

      setOpen(false)
    },
  })
  const saving = useStore(form.store, (state) => state.isSubmitting)

  return (
    <EditSheet
      open={open}
      onOpenChange={setOpen}
      title="Modifier le soignant"
      onSave={() => form.handleSubmit()}
      saving={saving}
    >
      <form.AppField
        name="name"
        validators={{
          onSubmit: ({ value }) =>
            value ? undefined : 'Le nom est nécessaire',
        }}
      >
        {(field) => <field.Input label="Nom" />}
      </form.AppField>

      <form.AppField name="thematicIDs">
        {(field) => (
          <field.MultiSelect
            label="Thématiques"
            options={thematicOptions}
            placeholder="Sélectionner des thématiques"
          />
        )}
      </form.AppField>

      {canLinkAccounts && (
        <div className="flex flex-col gap-2">
          <form.AppField name="accountIDs">
            {(field) => (
              <field.MultiSelect
                label="Comptes rattachés"
                options={accountOptions}
                placeholder="Aucun compte"
              />
            )}
          </form.AppField>
          <p className="text-sm text-text-light">
            Un compte n'incarne qu'un soignant dans ce service : le rattacher
            ici le retire de son soignant actuel.
          </p>
        </div>
      )}
    </EditSheet>
  )
}

export default SoignantSheet
