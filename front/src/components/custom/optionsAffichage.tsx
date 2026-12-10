import { Briefcase, Lock, Users } from 'lucide-react'
import { useId } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { Switch } from '@/components/ui/switch.tsx'

const option = (name: string, defaut = false) =>
  create<{ afficher: boolean; setAfficher: (afficher: boolean) => void }>()(
    persist(
      (set) => ({
        afficher: defaut,
        setAfficher: (afficher) => set({ afficher }),
      }),
      { name },
    ),
  )

// Les créneaux verrouillés sont masqués hors du Planning, sauf demande explicite.
export const useAfficherVerrouilles = option('afficher-verrouilles')
// Planning : affichés par défaut, réglage à part de l'Agenda.
export const useAfficherVerrouillesPlanning = option(
  'afficher-verrouilles-planning',
  true,
)
// Les créneaux internes (sans patient) aussi.
export const useAfficherInternes = option('afficher-internes')
// Dashboard : sans elle, les rendez-vous ne montrent pas les noms des patients.
export const useAfficherPatients = option('afficher-patients')

const OPTIONS = {
  verrouilles: { label: 'Créneaux verrouillés', Icon: Lock },
  verrouillesPlanning: { label: 'Créneaux verrouillés', Icon: Lock },
  internes: { label: 'Activités internes', Icon: Briefcase },
  patients: { label: 'Noms des patients', Icon: Users },
}

export type Option = keyof typeof OPTIONS

// Interrupteurs d'affichage, en bas du panneau.
export default function OptionsAffichage({ options }: { options: Option[] }) {
  const etats = {
    verrouilles: useAfficherVerrouilles(),
    verrouillesPlanning: useAfficherVerrouillesPlanning(),
    internes: useAfficherInternes(),
    patients: useAfficherPatients(),
  }
  return (
    <div className="flex flex-col gap-2.5 border-t border-border px-2 pt-3">
      {options.map((o) => (
        <Interrupteur key={o} option={o} etat={etats[o]} />
      ))}
    </div>
  )
}

function Interrupteur({
  option,
  etat,
}: {
  option: Option
  etat: { afficher: boolean; setAfficher: (afficher: boolean) => void }
}) {
  const id = useId()
  const { label, Icon } = OPTIONS[option]
  return (
    <div className="flex items-center gap-2.5">
      <Icon aria-hidden="true" className="w-4 h-4 text-text-light" />
      <label htmlFor={id} className="flex-1 cursor-pointer">
        {label}
      </label>
      <Switch
        id={id}
        checked={etat.afficher}
        onCheckedChange={etat.setAfficher}
      />
    </div>
  )
}
