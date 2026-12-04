import type { ReactNode } from 'react'

import { NO_SOIGNANT_KEY } from '../../../constants/soignant.constant.ts'
import { useSoignantQueries } from '../../../queries/useSoignant.ts'
import { useSoignantStore } from '../../../store/useSoignantStore.ts'
import FiltreListe from './filtreListe.tsx'

interface SoignantFilterSectionProps {
  /** Titre de la section : texte simple ou sélecteur de mode. */
  title: ReactNode
  /** Agenda : nombre de créneaux du jour par soignant. */
  compteurs?: Map<string, number>
}

function SoignantFilterSection({
  title,
  compteurs,
}: SoignantFilterSectionProps) {
  useSoignantQueries()
  const tous = useSoignantStore((state) => state.soignants)
  const toggleSoignant = useSoignantStore((state) => state.toggleSoignant)
  const selectAllSoignants = useSoignantStore(
    (state) => state.selectAllSoignants,
  )
  const unselectSoignant = useSoignantStore((state) => state.unselectSoignant)
  const selection = useSoignantStore((state) => state.selectedSoignantIDs)

  // Sans couleur propre, la case prend le bleu de la sélection.
  const items = [
    {
      id: NO_SOIGNANT_KEY,
      name: 'Sans soignant',
      couleur: 'var(--primary)',
      apart: true,
    },
    ...tous
      .filter((s) => !s.hidden)
      .map((s) => ({
        id: s.id,
        name: s.name,
        couleur: s.color || 'var(--primary)',
      })),
  ]

  return (
    <FiltreListe
      title={title}
      items={items}
      selection={selection}
      compteurs={compteurs}
      onToggle={toggleSoignant}
      onTous={selectAllSoignants}
      onAucun={() => unselectSoignant()}
    />
  )
}

export default SoignantFilterSection
