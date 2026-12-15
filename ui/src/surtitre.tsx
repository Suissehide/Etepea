import type React from 'react'

import { cn } from './cn'

// Petit titre en capitales au-dessus d'un groupe (sommaires, menus, colonnes de réglages).
// `menu` : version un peu plus foncée, pour les libellés de groupe dans les listes déroulantes.
export const classeSurtitre = (variante: 'groupe' | 'menu' = 'groupe') =>
  cn(
    'text-[11px] uppercase tracking-wider confort:text-[12.5px]',
    variante === 'menu'
      ? 'font-semibold text-text-light select-none'
      : 'font-bold text-[#94a3b8]',
  )

export function Surtitre({
  variante = 'groupe',
  as: Balise = 'p',
  className,
  ...props
}: React.HTMLAttributes<HTMLElement> & {
  variante?: 'groupe' | 'menu'
  as?: 'p' | 'h2' | 'div'
}) {
  return (
    <Balise className={cn(classeSurtitre(variante), className)} {...props} />
  )
}
