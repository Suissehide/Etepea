import type React from 'react'

import { cn } from '../../libs/utils.ts'

// Nombre dans une pastille (filtres actifs, éléments choisis).
export function Compteur({
  valeur,
  className,
}: {
  valeur: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-[5px] text-xs font-bold text-white',
        className,
      )}
    >
      {valeur}
    </span>
  )
}
