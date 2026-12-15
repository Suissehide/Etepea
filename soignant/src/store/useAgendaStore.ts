import dayjs from 'dayjs'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type VueAgenda = 'liste' | 'soignant'

// Jour choisi (YYYY-MM-DD) partagé entre la page et le mini-calendrier du panneau.
export const useAgendaStore = create<{
  jour: string
  vue: VueAgenda
  setJour: (jour: string) => void
  setVue: (vue: VueAgenda) => void
}>()(
  persist(
    (set) => ({
      jour: dayjs.utc().format('YYYY-MM-DD'),
      vue: 'liste',
      setJour: (jour) => set({ jour }),
      setVue: (vue) => set({ vue }),
    }),
    { name: 'agenda' },
  ),
)
