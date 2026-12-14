import { Check } from 'lucide-react'

import { cn } from '../../libs/utils.ts'

// Case cochée dessinée dans les menus déroulants (l'élément de menu porte l'état).
export function CocheMenu({ coche }: { coche: boolean }) {
  return (
    <div className="w-4 h-4 border border-primary rounded flex items-center justify-center">
      {coche && <Check size={12} strokeWidth={3} className="text-primary" />}
    </div>
  )
}

// Vraie case à cocher (input), avec la coche dessinée par-dessus ; tâches, convocations.
export function CaseACocher({
  coche,
  onChange,
  disabled,
  'aria-label': ariaLabel,
  className,
}: {
  coche: boolean
  onChange?: () => void
  disabled?: boolean
  'aria-label': string
  className?: string
}) {
  return (
    <label
      className={cn(
        'relative w-5 h-5 shrink-0 inline-block cursor-pointer',
        className,
      )}
    >
      <input
        type="checkbox"
        checked={coche}
        onChange={onChange}
        disabled={disabled}
        aria-label={ariaLabel}
        className={`cursor-pointer appearance-none w-5 h-5 rounded-md border-[1.5px] ${coche ? 'bg-primary border-primary' : 'border-[#cbd5e1] bg-white'}`}
      />
      {coche && (
        <Check className="w-3.5 h-3.5 text-white absolute inset-0 m-auto pointer-events-none" />
      )}
    </label>
  )
}
