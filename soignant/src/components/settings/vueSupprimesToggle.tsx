import { ToggleGroup, ToggleGroupItem } from '@etepea/ui/toggleGroup'
import type { ReactNode } from 'react'

interface VueSupprimesToggleProps {
  showDeleted: boolean
  onShowDeletedChange: (showDeleted: boolean) => void
  feminin?: boolean
  label?: string
  // Libellés des deux vues, quand « Existants / Supprimés » ne convient pas (éditeurs : « Actifs / Retirés »).
  libelles?: [string, string]
  className?: string
  children?: ReactNode
}

// « Supprimés » est l'autre vue, pas une option ajoutée : un segmenté, pas un interrupteur.
export function VueSupprimesToggle({
  showDeleted,
  onShowDeletedChange,
  feminin = false,
  label = 'Éléments à afficher',
  libelles,
  className,
  children,
}: VueSupprimesToggleProps) {
  const e = feminin ? 'e' : ''
  return (
    <ToggleGroup
      aria-label={label}
      className={className}
      value={showDeleted ? 'supprimes' : 'actifs'}
      // Radix laisse désélectionner l'item actif : on ignore la valeur vide.
      onValueChange={(valeur) =>
        valeur && onShowDeletedChange(valeur === 'supprimes')
      }
    >
      <ToggleGroupItem value="actifs">
        {libelles?.[0] ?? `Existant${e}s`}
      </ToggleGroupItem>
      <ToggleGroupItem value="supprimes">
        {libelles?.[1] ?? `Supprimé${e}s`}
        {children}
      </ToggleGroupItem>
    </ToggleGroup>
  )
}
