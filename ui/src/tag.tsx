import type React from 'react'

import { cn } from './cn'

const TONS = {
  info: 'bg-primary/10 text-primary',
  succes: 'bg-green-100 text-green-800',
  attention: 'bg-amber-100 text-a-saisir-texte',
  danger: 'bg-red-100 text-red-800',
  neutre: 'bg-muted text-muted-foreground',
}

export type TonTag = keyof typeof TONS

// Statut court ; le texte porte le sens, la couleur ne fait que l'appuyer.
export function Tag({
  ton = 'neutre',
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { ton?: TonTag }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold',
        'confort:rounded-md confort:px-2 confort:py-1 confort:text-[13px]',
        TONS[ton],
        className,
      )}
      {...props}
    />
  )
}
