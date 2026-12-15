import { Check, Loader2Icon } from 'lucide-react'
import type { ReactNode } from 'react'

// apart : élément hors liste (Sans soignant, Hors parcours…), suivi d'un séparateur.
type Item = { id: string; name: string; couleur: string; apart?: boolean }

// Liste à cocher du panneau (soignants, parcours, salles) : en-tête fixe, seule la liste défile.
export default function FiltreListe({
  title,
  items,
  selection,
  isPending = false,
  compteurs,
  onToggle,
  onTous,
  onAucun,
}: {
  /** Titre de la section : texte simple ou sélecteur de mode. */
  title: ReactNode
  items: Item[]
  selection: string[]
  isPending?: boolean
  /** Agenda : nombre de créneaux du jour par élément. */
  compteurs?: Map<string, number>
  onToggle: (id: string) => void
  onTous: (ids: string[]) => void
  onAucun: () => void
}) {
  const coches = items.filter((item) => selection.includes(item.id))
  const tousCoches = items.length > 0 && coches.length === items.length
  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="shrink-0 flex justify-between items-center gap-2 px-2 pb-1 text-text-light">
        <div className="min-w-0">{title}</div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() =>
              tousCoches ? onAucun() : onTous(items.map((item) => item.id))
            }
            className="cursor-pointer text-xs font-semibold text-primary hover:underline"
          >
            {tousCoches ? 'Aucun' : 'Tous'}
          </button>
        )}
      </div>
      {isPending ? (
        <div className="flex-1 flex justify-center items-center py-4">
          <Loader2Icon className="size-6 animate-spin text-text-light" />
        </div>
      ) : (
        <ul className="flex-1 min-h-0 overflow-y-auto">
          {items.map((item) => {
            const coche = selection.includes(item.id)
            return (
              <li
                key={item.id}
                className={
                  item.apart ? 'mb-1 pb-1 border-b border-border' : undefined
                }
              >
                <button
                  type="button"
                  onClick={() => onToggle(item.id)}
                  aria-pressed={coche}
                  className="cursor-pointer w-full flex items-center gap-2.5 rounded-md px-2 py-1 text-left text-text-dark hover:bg-muted"
                >
                  <span
                    aria-hidden="true"
                    className="w-4 h-4 shrink-0 rounded flex items-center justify-center border-[1.5px]"
                    style={{
                      borderColor: item.couleur,
                      backgroundColor: coche ? item.couleur : undefined,
                    }}
                  >
                    {coche && (
                      <Check className="w-3 h-3 text-white" strokeWidth={3} />
                    )}
                  </span>
                  <span
                    className={`truncate ${coche ? '' : 'text-text-light'}`}
                  >
                    {item.name}
                  </span>
                  {compteurs && (
                    <span className="ml-auto text-xs text-text-light tabular-nums">
                      {compteurs.get(item.id) ?? 0}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
