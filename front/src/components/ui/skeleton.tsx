import { cn } from '../../libs/utils.ts'

// Même dessin que le squelette statique de index.html : la page ne saute pas quand React prend le relais.
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('rounded-md bg-border animate-pulse', className)}
    />
  )
}

// Largeurs variées : un bloc uniforme se lit comme une erreur d'affichage.
const LARGEURS = ['w-full', 'w-11/12', 'w-10/12', 'w-full', 'w-9/12']

export function SqueletteLignes({ lignes = 5 }: { lignes?: number }) {
  return (
    <div
      role="status"
      aria-label="Chargement"
      className="flex flex-col gap-3 py-2"
    >
      {Array.from({ length: lignes }, (_, i) => i).map((n) => (
        <Skeleton
          key={n}
          className={cn('h-4', LARGEURS[n % LARGEURS.length])}
        />
      ))}
    </div>
  )
}

export function SqueletteContenu() {
  return (
    <div
      role="status"
      aria-label="Chargement"
      className="flex flex-1 flex-col gap-5"
    >
      <Skeleton className="h-7 w-48" />
      <div className="flex gap-2">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-9 w-24" />
        <Skeleton className="ml-auto hidden h-9 w-32 md:block" />
      </div>
      <div className="flex flex-col gap-3">
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <Skeleton
            key={n}
            className={cn('h-10', LARGEURS[n % LARGEURS.length])}
          />
        ))}
      </div>
    </div>
  )
}

// Coquille de l'application : rail et panneau à partir de `md`, barres haute et basse en dessous.
export function SqueletteApplication() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-white">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3 md:hidden">
        <Skeleton className="size-8" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="ml-auto size-8 rounded-full" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="hidden w-rail shrink-0 flex-col items-center gap-3 border-r border-border py-4 md:flex">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={`rail-${i}`} className="size-10 rounded-xl" />
          ))}
        </div>
        <div className="hidden w-panneau shrink-0 flex-col gap-3 border-r border-border bg-surface-douce p-5 md:flex">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-9 w-full" />
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={`panneau-${i}`} className="h-4 w-40" />
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col px-3 py-3 md:px-6 md:py-5">
          <SqueletteContenu />
        </div>
      </div>
      <div className="flex h-16 shrink-0 items-center justify-around border-t border-border md:hidden">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={`barre-${i}`} className="size-8" />
        ))}
      </div>
    </div>
  )
}
