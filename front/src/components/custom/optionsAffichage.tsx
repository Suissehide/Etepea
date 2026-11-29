import { Briefcase, Lock, Users } from 'lucide-react'
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import {
  SEGMENT,
  SEGMENTS,
} from '@/components/custom/Calendar/barreCalendrier.tsx'
import { ToggleGroupItem } from '@/components/ui/toggle-group.tsx'
import { cn } from '@/libs/utils.ts'

const option = (name: string) =>
  create<{ afficher: boolean; setAfficher: (afficher: boolean) => void }>()(
    persist(
      (set) => ({
        afficher: false,
        setAfficher: (afficher) => set({ afficher }),
      }),
      { name },
    ),
  )

// MDS-70 : les créneaux verrouillés sont masqués hors du Planning, sauf demande explicite.
export const useAfficherVerrouilles = option('afficher-verrouilles')
// MDS-71 : les créneaux internes (sans patient) aussi.
export const useAfficherInternes = option('afficher-internes')
// Dashboard : les collectifs montrent leurs places libres plutôt que leurs patients.
export const useAfficherPatients = option('afficher-patients')

const OPTIONS = {
  verrouilles: {
    label: 'Verrouillés',
    titre: 'Afficher les créneaux verrouillés',
    Icon: Lock,
  },
  internes: {
    label: 'Internes',
    titre: 'Afficher les activités internes, sans patient',
    Icon: Briefcase,
  },
  patients: {
    label: 'Patients',
    titre: 'Afficher les patients des créneaux collectifs',
    Icon: Users,
  },
}

type Option = keyof typeof OPTIONS

export default function OptionsAffichage({ options }: { options: Option[] }) {
  const verrouilles = useAfficherVerrouilles()
  const internes = useAfficherInternes()
  const patients = useAfficherPatients()
  const etats = { verrouilles, internes, patients }
  return (
    <ToggleGroupPrimitive.Root
      type="multiple"
      aria-label="Afficher"
      className={cn('flex', SEGMENTS)}
      value={options.filter((o) => etats[o].afficher)}
      onValueChange={(actives: string[]) => {
        for (const o of options) {
          etats[o].setAfficher(actives.includes(o))
        }
      }}
    >
      {options.map((o) => {
        const { label, titre, Icon } = OPTIONS[o]
        return (
          <ToggleGroupItem
            key={o}
            value={o}
            title={titre}
            className={cn(SEGMENT, 'h-[30px] px-2.5')}
          >
            <Icon className="size-3.5" />
            {label}
          </ToggleGroupItem>
        )
      })}
    </ToggleGroupPrimitive.Root>
  )
}
