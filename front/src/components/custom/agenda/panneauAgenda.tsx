import dayjs from 'dayjs'
import { Lock } from 'lucide-react'
import { useId, useMemo } from 'react'

import { NO_SOIGNANT_KEY } from '../../../constants/soignant.constant.ts'
import { isSlotVisible } from '../../../libs/slotAvailability.ts'
import { useSlotsInRangeQuery } from '../../../queries/useSlot.ts'
import { useSoignantQueries } from '../../../queries/useSoignant.ts'
import { useAgendaStore } from '../../../store/useAgendaStore.ts'
import type { Slot } from '../../../types/slot.ts'
import { Switch } from '../../ui/switch.tsx'
import {
  useAfficherInternes,
  useAfficherVerrouilles,
} from '../optionsAffichage.tsx'
import SidebarDashboardFilter from '../sidebar/dashboardFilter.sidebar.tsx'
import MiniCalendrier from './miniCalendrier.tsx'

// Créneaux affichés du jour, par soignant. Comme la page, un créneau sans soignant affiché
// compte pour « Sans soignant ».
export const compterParSoignant = (slots: Slot[], masques: Set<string>) => {
  const compteurs = new Map<string, number>()
  for (const slot of slots) {
    const ids = (slot.slotTemplate?.soignants ?? [])
      .map((s) => s.id)
      .filter((id) => !masques.has(id))
    for (const id of ids.length > 0 ? ids : [NO_SOIGNANT_KEY]) {
      compteurs.set(id, (compteurs.get(id) ?? 0) + 1)
    }
  }
  return compteurs
}

export default function PanneauAgenda() {
  const jourChoisi = useAgendaStore((state) => state.jour)
  const jour = dayjs.utc(jourChoisi)
  const setJour = useAgendaStore((state) => state.setJour)
  const verrouilles = useAfficherVerrouilles()
  const afficherInternes = useAfficherInternes((state) => state.afficher)
  const idInterrupteur = useId()
  const { allSoignants } = useSoignantQueries()

  // Même requête que la page : le cache la partage.
  const range = useMemo(
    () => ({
      from: jourChoisi,
      to: dayjs.utc(jourChoisi).add(1, 'day').format('YYYY-MM-DD'),
    }),
    [jourChoisi],
  )
  const { slots } = useSlotsInRangeQuery(range)
  const compteurs = compterParSoignant(
    (slots ?? []).filter(
      (slot) =>
        isSlotVisible(slot) &&
        (afficherInternes || !slot.slotTemplate?.internal) &&
        (verrouilles.afficher || !slot.locked),
    ),
    new Set(
      (allSoignants ?? [])
        .filter((s) => s.inactive || s.hidden)
        .map((s) => s.id),
    ),
  )

  return (
    <div className="flex flex-col gap-3 px-1">
      <MiniCalendrier
        value={jour}
        onChange={(j) => setJour(j.format('YYYY-MM-DD'))}
      />
      <div className="flex flex-col -mx-1">
        <SidebarDashboardFilter compteurs={compteurs} />
      </div>
      <div className="flex items-center gap-2.5 border-t border-border px-2 pt-3">
        <Lock aria-hidden="true" className="w-4 h-4 text-text-light" />
        <label htmlFor={idInterrupteur} className="flex-1 cursor-pointer">
          Créneaux verrouillés
        </label>
        <Switch
          id={idInterrupteur}
          checked={verrouilles.afficher}
          onCheckedChange={verrouilles.setAfficher}
        />
      </div>
    </div>
  )
}
