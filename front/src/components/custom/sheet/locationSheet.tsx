import { useState } from 'react'

import { useAppForm } from '../../../hooks/formConfig.tsx'
import { useLocationMutations } from '../../../queries/useLocation.ts'
import type { Location } from '../../../types/location.ts'
import { EditSheet } from './editSheet.tsx'

// Monté à chaque ouverture (clé côté page) : le formulaire part de la salle telle qu'elle est.
function LocationSheet({ location }: { location: Location }) {
  const [open, setOpen] = useState(true)
  const { updateLocation } = useLocationMutations()

  const form = useAppForm({
    defaultValues: { name: location.name },
    onSubmit: ({ value }) => {
      if (value.name !== location.name) {
        updateLocation.mutate({ id: location.id, name: value.name })
      }
      setOpen(false)
    },
  })

  return (
    <EditSheet
      open={open}
      onOpenChange={setOpen}
      title="Modifier la salle"
      onSave={() => form.handleSubmit()}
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
    </EditSheet>
  )
}

export default LocationSheet
