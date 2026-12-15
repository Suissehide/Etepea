import type { LucideIcon } from 'lucide-react'
import type React from 'react'

import { cn } from './cn'

// Message quand il n'y a rien à montrer (liste vide, chargement en échec, rien de sélectionné).
// `zone` occupe toute la place restante et centre le message ; `liste` est un message
// compact, à l'intérieur d'un tableau ou d'une liste.
export function EtatVide({
  children,
  icone: Icone,
  variante = 'liste',
  className,
}: {
  children: React.ReactNode
  icone?: LucideIcon
  variante?: 'zone' | 'liste'
  className?: string
}) {
  return (
    <div
      className={cn(
        'text-text-light confort:text-[17px]',
        variante === 'zone'
          ? 'flex-1 flex flex-col items-center justify-center gap-3'
          : 'py-8 flex flex-col items-center gap-2 text-center text-sm',
        className,
      )}
    >
      {Icone && <Icone aria-hidden="true" className="h-7 w-7" />}
      {children}
    </div>
  )
}
