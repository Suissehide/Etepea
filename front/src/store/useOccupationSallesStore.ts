import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import { create } from 'zustand'

dayjs.extend(utc)

// Jour affiché (YYYY-MM-DD), partagé entre la page et le mini-calendrier du panneau.
export const useOccupationSallesStore = create<{
  jour: string
  setJour: (jour: string) => void
}>()((set) => ({
  jour: dayjs.utc().format('YYYY-MM-DD'),
  setJour: (jour) => set({ jour }),
}))
