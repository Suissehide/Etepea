import { Lock } from 'lucide-react'

import {
  TooltipContent,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from '../ui/tooltip.tsx'

// Espace insécable avant les deux-points, pour ne pas les laisser seuls en début de ligne.
const LABELS = {
  locked: 'Créneau verrouillé : impossible de rajouter des rendez-vous',
  archived:
    'Créneau supprimé, conservé pour ses rendez-vous : impossible de rajouter des rendez-vous',
}

// Bouton plutôt qu'icône : l'explication s'ouvre aussi au focus clavier.
export function ClosedBadge({ reason }: { reason?: keyof typeof LABELS }) {
  if (!reason) {
    return null
  }
  const label = LABELS[reason]
  return (
    <TooltipProvider>
      <TooltipRoot>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={label}
            className="inline-flex items-center rounded bg-slate-200 p-1 text-slate-600"
          >
            <Lock className="h-3.5 w-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </TooltipRoot>
    </TooltipProvider>
  )
}
