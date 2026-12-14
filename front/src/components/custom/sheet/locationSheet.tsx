import { useState } from 'react'

import { LOCATION_KIND_OPTIONS } from '../../../constants/location.constant.ts'
import { useAppForm } from '../../../hooks/formConfig.tsx'
import { useLocationMutations } from '../../../queries/useLocation.ts'
import type { Location, LocationKind } from '../../../types/location.ts'
import { EditSheet } from './editSheet.tsx'

// Monté à chaque ouverture (clé côté page) : le formulaire part de la salle telle qu'elle est.
function LocationSheet({ location }: { location: Location }) {
  const [open, setOpen] = useState(true)
  const { updateLocation } = useLocationMutations()

  const form = useAppForm({
    defaultValues: {
      name: location.name,
      kind: (location.kind ?? '') as LocationKind | '',
      capacity: location.capacity ?? undefined,
    },
    onSubmit: ({ value }) => {
      const kind = value.kind || null
      const capacity = value.capacity ?? null
      if (
        value.name !== location.name ||
        kind !== (location.kind ?? null) ||
        capacity !== (location.capacity ?? null)
      ) {
        updateLocation.mutate({
          id: location.id,
          name: value.name,
          kind,
          capacity,
        })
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
      <form.AppField name="kind">
        {(field) => (
          <field.Select
            label="Type"
            options={LOCATION_KIND_OPTIONS}
            placeholder="Aucun type"
            description="Plateau technique, salle de groupe, atelier, bureau de consultation : sert au filtre de l'occupation des salles."
          />
        )}
      </form.AppField>
      <form.AppField
        name="capacity"
        validators={{
          onSubmit: ({ value }) =>
            value === undefined || (Number.isInteger(value) && value >= 1)
              ? undefined
              : 'Un nombre entier, au moins 1',
        }}
      >
        {(field) => (
          <div className="flex flex-col gap-1">
            <field.Number label="Capacité" min={1} />
            <p className="text-[13px] leading-snug text-text-light text-pretty">
              Nombre de patients que la salle accueille. Un créneau qui propose
              plus de places est signalé.
            </p>
          </div>
        )}
      </form.AppField>
    </EditSheet>
  )
}

export default LocationSheet
