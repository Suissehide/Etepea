import { Check } from 'lucide-react'
import type React from 'react'

import { cn } from './cn'

// Case cochée dessinée dans les menus déroulants (l'élément de menu porte l'état).
export function CocheMenu({ coche }: { coche: boolean }) {
  return (
    <div className="w-4 h-4 border border-primary rounded flex items-center justify-center">
      {coche && <Check size={12} strokeWidth={3} className="text-primary" />}
    </div>
  )
}

// Vraie case à cocher (input), avec la coche dessinée par-dessus ; tâches, convocations.
// Avec `children`, le texte fait partie de la cible du clic.
export function CaseACocher({
  coche,
  onChange,
  disabled,
  'aria-label': ariaLabel,
  className,
  children,
}: {
  coche: boolean
  onChange?: () => void
  disabled?: boolean
  'aria-label'?: string
  className?: string
  children?: React.ReactNode
}) {
  return (
    <label
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-start gap-3',
        className,
      )}
    >
      <span className="relative h-5 w-5 shrink-0 confort:h-7 confort:w-7">
        <input
          type="checkbox"
          checked={coche}
          onChange={onChange}
          disabled={disabled}
          aria-label={ariaLabel}
          className={`m-0 block h-full w-full cursor-pointer appearance-none rounded-md border-[1.5px] ${coche ? 'bg-primary border-primary' : 'border-[#cbd5e1] bg-white'}`}
        />
        {coche && (
          <Check className="pointer-events-none absolute inset-0 m-auto h-3.5 w-3.5 text-white confort:h-5 confort:w-5" />
        )}
      </span>
      {children}
    </label>
  )
}
