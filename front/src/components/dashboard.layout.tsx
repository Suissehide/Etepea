import { useRouterState } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, Menu } from 'lucide-react'
import type React from 'react'
import { useEffect, useState } from 'react'

import { tenantKey } from '../hooks/useTenantSwitch.ts'
import { BandeauEchelle, useBandeauEchelle } from './custom/bandeauEchelle.tsx'
import { Inbox } from './custom/inbox/inbox.tsx'
import { Panneau } from './panneau.tsx'
import {
  BadgeDuService,
  LienSection,
  MenuDuCompte,
  Rail,
  useNavigation,
} from './rail.tsx'

interface DashboardLayoutProps {
  components?: string[]
  // Actions propres a la page, sous les actions rapides du panneau.
  quickActions?: React.ReactNode[]
  // Contenu propre du panneau, a la place du titre et du sommaire de la section
  // (super-admin : l'etablissement ouvert).
  panneau?: React.ReactNode
}

// Sous `md` : une tete (tiroir du panneau, service, notifications, compte) et les sections en bas.
function TeteMobile({ ouvrirPanneau }: { ouvrirPanneau: (() => void) | null }) {
  const { user, context, sectionActive } = useNavigation()
  return (
    <div className="md:hidden shrink-0 h-14 px-2 flex items-center gap-2 border-b border-border bg-white">
      {ouvrirPanneau && (
        <button
          type="button"
          onClick={ouvrirPanneau}
          aria-label="Ouvrir le panneau"
          className="cursor-pointer w-10 h-10 rounded-lg flex items-center justify-center text-text-light hover:bg-muted"
        >
          <Menu className="w-5 h-5" />
        </button>
      )}
      <BadgeDuService />
      <span className="flex-1 min-w-0 truncate font-semibold text-foreground">
        {sectionActive?.label}
      </span>
      {user && <Inbox key={tenantKey(context)} />}
      <MenuDuCompte />
    </div>
  )
}

function BarreMobile() {
  const { sections, sectionActive, params } = useNavigation()
  if (sections.length === 0) {
    return null
  }
  return (
    <nav
      aria-label="Sections"
      className="md:hidden shrink-0 h-16 px-1 flex items-center justify-around border-t border-border bg-white"
    >
      {sections.map((section) => (
        <LienSection
          key={section.cle}
          section={section}
          actif={section === sectionActive}
          params={params}
          className="flex-1 h-14 max-w-20"
        />
      ))}
    </nav>
  )
}

const CLE_REPLIE = 'etepea.panneau-replie'

function DashboardLayout({
  components,
  quickActions,
  panneau,
  children,
}: DashboardLayoutProps & {
  children: React.ReactNode
}) {
  // Sous `md`, le panneau est un tiroir : ferme par defaut, referme a chaque navigation.
  const [tiroirOuvert, setTiroirOuvert] = useState(false)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [cheminVu, setCheminVu] = useState(pathname)
  if (pathname !== cheminVu) {
    setCheminVu(pathname)
    setTiroirOuvert(false)
  }
  const bandeau = useBandeauEchelle()
  // L'administration d'établissement n'a rien à mettre dans le panneau ; la plateforme
  // non plus, sauf sur un établissement ouvert, qui fournit le sien.
  const echelle = useNavigation().courant?.scale
  const avecPanneau =
    echelle === 'platform' ? panneau !== undefined : echelle !== 'establishment'
  // A partir de `md`, le panneau se replie ; le choix est retenu d'une page a l'autre.
  const [replie, setReplie] = useState(
    () => localStorage.getItem(CLE_REPLIE) === '1',
  )
  const replier = (valeur: boolean) => {
    localStorage.setItem(CLE_REPLIE, valeur ? '1' : '0')
    setReplie(valeur)
  }

  useEffect(() => {
    if (!tiroirOuvert) {
      return
    }
    const fermer = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTiroirOuvert(false)
      }
    }
    document.addEventListener('keydown', fermer)
    return () => document.removeEventListener('keydown', fermer)
  }, [tiroirOuvert])

  // Le panneau est toujours visible a partir de `md` ; `inert` ne vaut que pour le tiroir ferme.
  const [ecranLarge, setEcranLarge] = useState(
    () => window.matchMedia?.('(min-width: 768px)').matches ?? true,
  )
  useEffect(() => {
    const requete = window.matchMedia?.('(min-width: 768px)')
    if (!requete) {
      return
    }
    const suivre = () => setEcranLarge(requete.matches)
    requete.addEventListener('change', suivre)
    return () => requete.removeEventListener('change', suivre)
  }, [])

  return (
    <div className="h-dvh flex flex-col overflow-hidden bg-white text-foreground">
      {bandeau && <BandeauEchelle bandeau={bandeau} />}
      <TeteMobile
        ouvrirPanneau={avecPanneau ? () => setTiroirOuvert(true) : null}
      />
      <div className="relative flex flex-1 min-h-0">
        <Rail />
        {avecPanneau && tiroirOuvert && (
          <button
            type="button"
            aria-label="Fermer le panneau"
            onClick={() => setTiroirOuvert(false)}
            className="md:hidden fixed inset-0 z-30 bg-black/40"
          />
        )}
        {avecPanneau && (
          <>
            <Panneau
              components={components ?? []}
              actionsDeLaPage={quickActions}
              contenu={panneau}
              ouvert={(ecranLarge && !replie) || tiroirOuvert}
              replie={replie}
            />
            {/* Hors du panneau et de `main` : leur overflow-hidden couperait la moitie qui deborde. */}
            <button
              type="button"
              onClick={() => replier(!replie)}
              aria-label={replie ? 'Déplier le panneau' : 'Replier le panneau'}
              aria-expanded={!replie}
              title={replie ? 'Déplier le panneau' : 'Replier le panneau'}
              className={`hidden md:flex absolute top-[23px] z-20 -translate-x-1/2 w-[30px] h-[30px] rounded-full items-center justify-center bg-white border border-border shadow-sm text-text-light hover:text-text-dark hover:bg-muted cursor-pointer transition-[left] duration-300 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                replie
                  ? 'left-rail'
                  : 'left-[calc(var(--spacing-rail)_+_var(--spacing-panneau))]'
              }`}
            >
              {replie ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          </>
        )}
        <main className="relative flex-1 min-w-0 flex flex-col overflow-hidden px-3 py-3 md:py-5 md:pl-6 md:pr-6">
          {/* -m-1 p-1 : l'anneau de focus d'un champ au bord n'est pas rogné par le défilement. */}
          <div className="flex-1 min-h-0 flex flex-col overflow-auto -m-1 p-1">
            {children}
          </div>
        </main>
      </div>
      <BarreMobile />
    </div>
  )
}

export default DashboardLayout
