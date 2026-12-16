import { cn } from '@etepea/ui/cn'
import { Etiquette } from '@etepea/ui/etiquette'
import { Check, FilePen } from 'lucide-react'

/** État d'un parcours théorique : Brouillon (Planning seulement) ou Publié. */
export const EtiquetteEtatParcours = ({
  brouillon,
  className,
}: {
  brouillon: boolean
  className?: string
}) =>
  brouillon ? (
    <Etiquette ton="alerte" className={className}>
      <FilePen className="size-3" />
      Brouillon
    </Etiquette>
  ) : (
    <Etiquette ton="succes" className={className}>
      <Check className="size-3" />
      Publié
    </Etiquette>
  )

/** Calque hachuré posé sur un créneau d'un parcours en brouillon. */
export const CalqueBrouillon = ({
  visible = true,
  className,
}: {
  visible?: boolean
  className?: string
}) =>
  visible ? (
    <div
      aria-hidden
      className={cn(
        'motif-brouillon pointer-events-none absolute inset-0 z-[1] rounded-sm border-[1.5px] border-dashed border-slate-900/45',
        className,
      )}
    />
  ) : null
