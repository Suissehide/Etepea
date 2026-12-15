import type { ReactNode } from 'react'

import { useLocationQueries } from '../../../queries/useLocation.ts'
import { useDashboardFilterStore } from '../../../store/useDashboardFilterStore.ts'
import { NO_LOCATION_KEY } from '../planning/locationFilter.tsx'
import FiltreListe from './filtreListe.tsx'

interface LocationFilterSectionProps {
  /** Titre de la section : texte simple ou sélecteur de mode. */
  title: ReactNode
}

function LocationFilterSection({ title }: LocationFilterSectionProps) {
  const { locations, isPending } = useLocationQueries()
  const toggleLocation = useDashboardFilterStore(
    (state) => state.toggleLocation,
  )
  const selectAllLocations = useDashboardFilterStore(
    (state) => state.selectAllLocations,
  )
  const unselectLocations = useDashboardFilterStore(
    (state) => state.unselectLocations,
  )
  const selection = useDashboardFilterStore(
    (state) => state.selectedLocationIDs,
  )

  return (
    <FiltreListe
      title={title}
      items={[
        {
          id: NO_LOCATION_KEY,
          name: 'Sans salle',
          couleur: 'var(--primary)',
          apart: true,
        },
        ...(locations ?? []).map((l) => ({
          id: l.id,
          name: l.name,
          couleur: 'var(--primary)',
        })),
      ]}
      selection={selection}
      isPending={isPending}
      onToggle={toggleLocation}
      onTous={selectAllLocations}
      onAucun={() => unselectLocations()}
    />
  )
}

export default LocationFilterSection
