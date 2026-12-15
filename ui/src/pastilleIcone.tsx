import { FilePlus, type LucideIcon } from 'lucide-react'
import { Dialog } from 'radix-ui'
import type React from 'react'

import { cn } from './cn'

const TONS = {
  primaire: { fond: 'bg-[#dbe6fd]', icone: 'text-primary' },
  danger: { fond: 'bg-red-100', icone: 'text-red-700' },
}

// Icône dans un rond teinté, en tête des fenêtres.
export function PastilleIcone({
  icone: Icone,
  ton = 'primaire',
}: {
  icone: LucideIcon
  ton?: keyof typeof TONS
}) {
  return (
    <span
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full confort:h-14 confort:w-14',
        TONS[ton].fond,
      )}
    >
      <Icone size={18} className={TONS[ton].icone} />
    </span>
  )
}

// En-tête des fenêtres : pastille, titre, sous-titre. `pr-14` laisse la place à la croix.
export function PopupTeteIcone({
  icone,
  ton,
  titre,
  description,
}: {
  icone: LucideIcon
  ton?: keyof typeof TONS
  titre: React.ReactNode
  description?: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-3.5 border-b border-border px-5 py-[18px] pr-14">
      <PastilleIcone icone={icone} ton={ton} />
      <div className="flex flex-col gap-0.5">
        <Dialog.Title className="m-0 text-lg font-bold text-foreground">
          {titre}
        </Dialog.Title>
        {description && (
          <span className="text-[13px] text-text-light">{description}</span>
        )}
      </div>
    </div>
  )
}

// Icône sur double halo, en tête des panneaux latéraux et des anciennes fenêtres.
export function IconeHalo({ icone: Icone }: { icone?: LucideIcon }) {
  return (
    <div className="pl-2 relative flex justify-center items-center before:z-[-1] before:absolute before:bg-primary/30 before:rounded-full before:w-6.5 before:h-6.5 after:z-[-1] after:absolute after:bg-primary/10 after:rounded-full after:w-9.5 after:h-9.5">
      {Icone ? (
        <Icone className="h-4 w-4 text-primary z-1" />
      ) : (
        <FilePlus
          fill="#2563eb"
          strokeWidth={1}
          className="h-4 w-4 text-card z-1"
        />
      )}
    </div>
  )
}
