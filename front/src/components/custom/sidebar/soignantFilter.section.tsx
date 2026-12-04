import { Check, CheckCheck, X } from 'lucide-react'
import type { ReactNode } from 'react'

import { NO_SOIGNANT_KEY } from '../../../constants/soignant.constant.ts'
import { useSoignantQueries } from '../../../queries/useSoignant.ts'
import { useSoignantStore } from '../../../store/useSoignantStore.ts'
import { selectionPillClass } from './sidebarFilter.styles.ts'

// Sans couleur propre, la case prend le bleu de la sélection.
const couleur = (soignant: { color?: string }) =>
  soignant.color ?? 'var(--primary)'

interface SoignantFilterSectionProps {
  /** Titre de la section : texte simple ou sélecteur de mode. */
  title: ReactNode
  /** Agenda : nombre de créneaux du jour par soignant, et un lien « Tous ». */
  compteurs?: Map<string, number>
}

function SoignantFilterSection({
  title,
  compteurs,
}: SoignantFilterSectionProps) {
  useSoignantQueries()

  const tous = useSoignantStore((state) => state.soignants)
  const soignants = [
    ...tous.filter((s) => !s.hidden),
    { id: NO_SOIGNANT_KEY, name: 'Sans soignant' },
  ]
  const toggleSoignant = useSoignantStore((state) => state.toggleSoignant)
  const selectAllSoignants = useSoignantStore(
    (state) => state.selectAllSoignants,
  )
  const unselectSoignant = useSoignantStore((state) => state.unselectSoignant)
  const selectedSoignantIDs = useSoignantStore(
    (state) => state.selectedSoignantIDs,
  ).filter((id) => soignants.some((s) => s.id === id))
  const tousCoches = selectedSoignantIDs.length === soignants.length

  return (
    <>
      <div className="pl-4 pr-2 flex justify-between items-center text-text-light py-2">
        <div className="flex items-center gap-2 min-w-0">
          {title}
          {soignants.length > 0 &&
            !compteurs &&
            (selectedSoignantIDs.length > 0 ? (
              <button
                type="button"
                onClick={() => unselectSoignant()}
                className={selectionPillClass}
              >
                <X className="w-3 h-3" />
                Tout décocher
              </button>
            ) : (
              <button
                type="button"
                onClick={() => selectAllSoignants(soignants.map((s) => s.id))}
                className={selectionPillClass}
              >
                <CheckCheck className="w-3 h-3" />
                Tout cocher
              </button>
            ))}
        </div>
        {compteurs && soignants.length > 0 && (
          <button
            type="button"
            onClick={() =>
              tousCoches
                ? unselectSoignant()
                : selectAllSoignants(soignants.map((s) => s.id))
            }
            className="cursor-pointer text-xs font-semibold text-primary hover:underline"
          >
            {tousCoches ? 'Aucun' : 'Tous'}
          </button>
        )}
      </div>
      <ul className="mx-2 px-2 py-2 flex-1 flex flex-col min-h-0 overflow-y-auto rounded-lg [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {soignants.map((soignant) => {
          const isSelected = selectedSoignantIDs.includes(soignant.id)
          return (
            <li
              key={soignant.id}
              className="w-full flex justify-between items-center gap-2 rounded-lg text-text-dark hover:bg-muted"
            >
              <button
                type="button"
                onClick={() => toggleSoignant(soignant.id)}
                aria-pressed={isSelected}
                className="cursor-pointer w-full py-1.5 px-2"
              >
                <span className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="w-4 h-4 shrink-0 rounded flex items-center justify-center border-[1.5px]"
                    style={{
                      borderColor: couleur(soignant),
                      backgroundColor: isSelected
                        ? couleur(soignant)
                        : undefined,
                    }}
                  >
                    {isSelected && (
                      <Check className="w-3 h-3 text-white" strokeWidth={3} />
                    )}
                  </span>
                  <span
                    className={`truncate ${isSelected ? '' : 'text-text-light'}`}
                  >
                    {soignant.name}
                  </span>
                  {compteurs && (
                    <span className="ml-auto text-xs text-text-light tabular-nums">
                      {compteurs.get(soignant.id) ?? 0}
                    </span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

export default SoignantFilterSection
