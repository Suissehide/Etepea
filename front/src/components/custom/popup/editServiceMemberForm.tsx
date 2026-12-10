import { Check, Pencil, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useAppForm } from '../../../hooks/formConfig.tsx'
import { useGrantableRoles } from '../../../queries/useRoles.ts'
import { useServiceMemberMutations } from '../../../queries/useServiceMembers.ts'
import { useSoignantQueries } from '../../../queries/useSoignant.ts'
import type { ServiceMember } from '../../../types/serviceMember.ts'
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

// Le role et les soignants incarnes dans CE service. Le rattachement a l'etablissement et
// les affectations aux autres services restent a l'administration (`members:manage`).
function EditServiceMemberForm({ member }: { member: ServiceMember }) {
  const [open, setOpen] = useState(false)
  const { setRole, setSoignants } = useServiceMemberMutations()
  const { allSoignants } = useSoignantQueries()
  const soignantOptions = (allSoignants ?? [])
    .map((s) => ({ value: s.id, label: s.name }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'))
  const { roles } = useGrantableRoles()
  // Le rôle actuel reste affiché même supprimé ou hors des droits de l'appelant.
  const roleOptions = [
    ...roles.map((r) => ({ value: r.id, label: r.name })),
    ...(roles.some((r) => r.id === member.role.id)
      ? []
      : [{ value: member.role.id, label: member.role.name }]),
  ]

  const form = useAppForm({
    defaultValues: {
      roleId: member.role.id,
      soignantIds: member.soignantIds,
    },
    onSubmit: ({ value }) => {
      if (value.roleId !== member.role.id) {
        setRole.mutate({ affectationId: member.id, roleId: value.roleId })
      }
      const { soignantIds } = value
      if (
        soignantIds.length !== member.soignantIds.length ||
        soignantIds.some((id) => !member.soignantIds.includes(id))
      ) {
        setSoignants.mutate({ affectationId: member.id, soignantIds })
      }
      setOpen(false)
    },
  })

  useEffect(() => {
    if (open) {
      form.reset({
        roleId: member.role.id,
        soignantIds: member.soignantIds,
      })
    }
  }, [open, member, form])

  return (
    <Popup modal={true} open={open} onOpenChange={setOpen}>
      <PopupTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          onClick={() => setOpen(true)}
          title="Modifier le membre"
        >
          <Pencil className="w-4 h-4" />
        </Button>
      </PopupTrigger>

      <PopupContent>
        <PopupHeader>
          <PopupTitle className="font-bold text-xl">
            Membre du service
          </PopupTitle>
        </PopupHeader>

        <PopupBody>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              await form.handleSubmit()
            }}
            className="space-y-4 max-w-md"
          >
            <p className="text-sm text-text-dark font-medium">
              {member.user.email}
            </p>

            <form.AppField name="roleId">
              {(field) => (
                <field.Select
                  label="Rôle"
                  options={roleOptions}
                  clearable={false}
                />
              )}
            </form.AppField>

            <form.AppField name="soignantIds">
              {(field) => (
                <field.MultiSelect
                  label="Soignants"
                  options={soignantOptions}
                  placeholder="Aucun soignant"
                />
              )}
            </form.AppField>
          </form>
        </PopupBody>

        <PopupFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            <X className="w-4 h-4" />
            Annuler
          </Button>
          <Button
            variant="default"
            onClick={() => form.handleSubmit()}
            isLoading={setRole.isPending || setSoignants.isPending}
          >
            <Check className="w-4 h-4" />
            Enregistrer
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}

export default EditServiceMemberForm
