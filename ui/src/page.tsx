import type React from 'react'

import { cn } from './cn'

// Ossature commune des pages du contenu principal (Réglages, Administration, Super-admin…).

type PageProps = React.HTMLAttributes<HTMLDivElement> & {
  // `false` laisse la page grandir avec son contenu (le défilement se fait alors au-dessus) ;
  // par défaut elle tient dans l'écran et ses enfants défilent.
  ajusteEcran?: boolean
}

export function Page({ ajusteEcran = true, className, ...props }: PageProps) {
  return (
    <div
      className={cn(
        'flex-1 bg-background rounded-lg flex flex-col w-full gap-4',
        ajusteEcran && 'min-h-0',
        className,
      )}
      {...props}
    />
  )
}

export function PageTitre({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h1
      className={cn(
        'h-9 flex items-center text-text-dark text-xl font-semibold confort:h-auto confort:text-[26px] confort:font-bold confort:text-foreground',
        className,
      )}
      {...props}
    />
  )
}

// Titre à gauche, actions de la page à droite ; passe à la ligne sur écran étroit.
export function PageEntete({
  titre,
  children,
  className,
}: {
  titre: React.ReactNode
  children?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap justify-between items-center gap-3',
        className,
      )}
    >
      <PageTitre>{titre}</PageTitre>
      {children}
    </div>
  )
}
