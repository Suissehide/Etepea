import { CalendarDays, ChartColumn, Route as Parcours } from 'lucide-react'
import type React from 'react'

import { Logo } from '@/components/custom/logo'
import { cn } from '../../libs/utils.ts'

const ATOUTS = [
  {
    icone: CalendarDays,
    titre: 'Planning des parcours collectifs',
    detail: 'Cycles, créneaux, salles et soignants',
  },
  {
    icone: Parcours,
    titre: 'Dossier et parcours du patient',
    detail: 'Diagnostic, objectifs, séances suivies',
  },
  {
    icone: ChartColumn,
    titre: 'Pilotage et indicateurs ARS',
    detail: 'Activité, occupation, rapports annuels',
  },
]

// Le décor des pages publiques des soignants : panneau bleu nuit (logo, ce que fait l'outil,
// carrés animés) à gauche, formulaire à droite. Sur téléphone, le panneau devient un bandeau.
// L'espace patient a sa propre page, claire : les deux ne se confondent pas.
export const AuthLayout = ({ children }: { children: React.ReactNode }) => (
  <div className="min-h-screen w-full flex flex-col md:flex-row bg-white">
    <aside className="relative overflow-hidden bg-foreground text-white shrink-0 h-16 px-5 flex items-center md:h-auto md:w-[44%] md:max-w-[560px] md:flex-col md:items-stretch md:px-12 md:py-10">
      <div className="hidden md:block absolute right-[-30%] bottom-[-20%] animate-bounce subtle-bounce">
        <div className="rotate-[60deg] w-[420px] h-[420px] bg-gradient-to-b from-primary to-transparent rounded-[5rem]" />
      </div>
      <div
        className="hidden md:block absolute left-[-35%] top-[-25%] opacity-55 animate-bounce subtle-bounce"
        style={{ animationDelay: '-1.7s' }}
      >
        <div className="rotate-[210deg] w-[360px] h-[360px] bg-gradient-to-b from-primary to-transparent rounded-[5rem]" />
      </div>

      <h1 className="relative m-0 text-2xl font-bold md:text-[26px]">
        <Logo />
      </h1>

      <div className="relative hidden md:flex flex-1 flex-col justify-center gap-7">
        <p className="m-0 max-w-[380px] text-3xl font-bold leading-tight text-pretty">
          L'outil des équipes d'éducation thérapeutique
        </p>
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {ATOUTS.map(({ icone: Icone, titre, detail }) => (
            <li key={titre} className="flex items-start gap-3.5">
              <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] bg-white/10 text-[#93c5fd]">
                <Icone aria-hidden="true" className="h-[19px] w-[19px]" />
              </span>
              <span>
                <span className="block text-[15px] font-semibold">{titre}</span>
                <span className="text-[13.5px] text-[#94a3b8]">{detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="relative m-0 hidden md:block text-xs text-[#64748b]">
        Hébergement de données de santé certifié
      </p>
    </aside>

    <main className="flex flex-1 items-start justify-center px-5 py-8 md:items-center md:px-10">
      {children}
    </main>
  </div>
)

export const AuthCard = ({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) => (
  <div
    className={cn('flex w-full max-w-[380px] flex-col items-center', className)}
  >
    {children}
  </div>
)
