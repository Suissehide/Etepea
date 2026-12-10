import { EyeOff, RotateCcw, Stethoscope } from 'lucide-react'

import { NO_SOIGNANT_KEY } from '../../../constants/soignant.constant.ts'
import type { Soignant } from '../../../types/soignant.ts'
import DropdownFilter, {
  type DropdownFilterAction,
  type DropdownFilterItem,
} from '../../ui/dropdownFilter.tsx'

type SoignantFilterProps = {
  soignants: Soignant[]
  hiddenIds: Set<string>
  onToggle: (id: string, checked: boolean) => void
  onReset: () => void
  onHideAll: () => void
  sousMenu?: boolean
}

function SoignantFilter({
  soignants,
  hiddenIds,
  onToggle,
  onReset,
  onHideAll,
  sousMenu,
}: SoignantFilterProps) {
  const filters: DropdownFilterItem[] = [
    {
      id: NO_SOIGNANT_KEY,
      label: 'Sans soignant',
      checked: !hiddenIds.has(NO_SOIGNANT_KEY),
    },
    ...soignants.map((soignant) => ({
      id: soignant.id,
      label: soignant.name,
      checked: !hiddenIds.has(soignant.id),
      group: 'Soignants',
    })),
  ]

  const hiddenCount = hiddenIds.size
  const visibleCount = filters.filter((filter) => filter.checked).length

  const headerAction: DropdownFilterAction =
    hiddenCount > 0
      ? { label: 'Tout afficher', icon: RotateCcw, onSelect: onReset }
      : { label: 'Tout décocher', icon: EyeOff, onSelect: onHideAll }

  return (
    <DropdownFilter
      filters={filters}
      onFilterChange={onToggle}
      triggerLabel="Soignants"
      actif={hiddenCount > 0}
      compteur={visibleCount}
      titreCompteur={`${visibleCount} affiché${visibleCount > 1 ? 's' : ''} sur ${filters.length}`}
      TriggerIcon={Stethoscope}
      headerAction={headerAction}
      sousMenu={sousMenu}
    />
  )
}

export default SoignantFilter
