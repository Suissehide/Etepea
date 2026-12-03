import { create } from 'zustand'

import {
  ANNEES,
  anneeCivile,
  type Periode,
} from '../components/custom/periodPicker.tsx'

// Période commune aux écrans du Pilotage, réglée dans le panneau : elle reste d'une page à l'autre.
export const usePilotagePeriodeStore = create<{
  periode: Periode
  setPeriode: (periode: Periode) => void
}>((set) => ({
  periode: anneeCivile(ANNEES[0]),
  setPeriode: (periode) => set({ periode }),
}))
