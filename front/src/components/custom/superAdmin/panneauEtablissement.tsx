import { Link } from '@tanstack/react-router'
import {
  ChevronLeft,
  Eye,
  History,
  KeyRound,
  MoreHorizontal,
  Network,
  Users,
} from 'lucide-react'
import { useState } from 'react'

import { useToast } from '../../../hooks/useToast.ts'
import type { EstablishmentDetail } from '../../../types/superAdmin.ts'
import { Button } from '../../ui/button.tsx'
import {
  PopoverContent,
  PopoverMenuItem,
  PopoverRoot,
  PopoverTrigger,
} from '../../ui/popover.tsx'
import CreateGrantForm from '../popup/createGrantForm.tsx'
import { ActiveGrantNotice } from './activeGrantNotice.tsx'

// Sections de la fiche d'un établissement, portées par le paramètre `section` de l'URL.
export const SECTIONS_ETABLISSEMENT = [
  'apercu',
  'services',
  'membres',
  'journal',
] as const
export type SectionEtablissement = (typeof SECTIONS_ETABLISSEMENT)[number]

const LIEN =
  'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-text-dark outline-none hover:bg-muted focus-visible:bg-muted aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary'

function MenuEtablissement({
  establishment,
  onRenommer,
  onDesactiver,
  onReactiver,
}: {
  establishment: EstablishmentDetail
  onRenommer: () => void
  onDesactiver: () => void
  onReactiver: () => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const { toast } = useToast()
  const choisir = (action: () => void) => () => {
    setOuvert(false)
    action()
  }
  const copier = async () => {
    await navigator.clipboard.writeText(establishment.id)
    toast({ title: 'Identifiant copié' })
  }
  return (
    <PopoverRoot open={ouvert} onOpenChange={setOuvert}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="shrink-0 bg-white"
          aria-label="Autres actions sur l'établissement"
          title="Autres actions"
        >
          <MoreHorizontal className="w-4 h-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60">
        <PopoverMenuItem onClick={choisir(onRenommer)}>
          Renommer
        </PopoverMenuItem>
        <PopoverMenuItem onClick={choisir(() => void copier())}>
          Copier l'identifiant
        </PopoverMenuItem>
        {establishment.deactivatedAt === null ? (
          <PopoverMenuItem
            variant="destructive"
            onClick={choisir(onDesactiver)}
          >
            Désactiver l'établissement
          </PopoverMenuItem>
        ) : (
          <PopoverMenuItem onClick={choisir(onReactiver)}>
            Réactiver l'établissement
          </PopoverMenuItem>
        )}
      </PopoverContent>
    </PopoverRoot>
  )
}

// Panneau de la fiche d'un établissement (maquette 33e) : le seul panneau de l'échelle plateforme.
// Il porte l'établissement ouvert (nom, actions) et le sommaire de ses sections.
export function PanneauEtablissement({
  establishment,
  section,
  onRenommer,
  onDesactiver,
  onReactiver,
}: {
  establishment: EstablishmentDetail
  section: SectionEtablissement
  onRenommer: () => void
  onDesactiver: () => void
  onReactiver: () => void
}) {
  const actifs = establishment.services.filter((s) => s.deactivatedAt === null)
  const entrees: {
    section: SectionEtablissement
    label: string
    icone: typeof Eye
    compte?: number
  }[] = [
    { section: 'apercu', label: 'Aperçu', icone: Eye },
    {
      section: 'services',
      label: 'Services',
      icone: Network,
      compte: actifs.length,
    },
    {
      section: 'membres',
      label: 'Membres',
      icone: Users,
      compte: establishment.accountCount,
    },
    { section: 'journal', label: 'Journal', icone: History },
  ]
  return (
    <div className="flex flex-col gap-3 h-full min-h-0">
      <Link
        to="/super-admin"
        className="flex items-center gap-1 self-start pl-1 text-xs text-text-light hover:text-text-dark"
      >
        <ChevronLeft aria-hidden="true" className="w-3.5 h-3.5" />
        Établissements
      </Link>
      <p className="pl-1 text-base font-bold leading-snug text-foreground">
        {establishment.name}
      </p>
      <div className="flex gap-2">
        <CreateGrantForm
          establishmentId={establishment.id}
          trigger={
            <Button className="flex-1 gap-1.5">
              <KeyRound aria-hidden="true" className="w-4 h-4" />
              Accès temporaire
            </Button>
          }
        />
        <MenuEtablissement
          establishment={establishment}
          onRenommer={onRenommer}
          onDesactiver={onDesactiver}
          onReactiver={onReactiver}
        />
      </div>
      <nav aria-label="Sections de l'établissement" className="flex flex-col">
        {entrees.map(({ section: cible, label, icone: Icone, compte }) => (
          <Link
            key={cible}
            to="/super-admin/$establishmentId"
            params={{ establishmentId: establishment.id }}
            search={{ section: cible }}
            aria-current={cible === section ? 'page' : undefined}
            className={LIEN}
          >
            <Icone aria-hidden="true" className="w-4 h-4 shrink-0" />
            <span className="flex-1">{label}</span>
            {compte !== undefined && (
              <span className="text-xs text-text-light tabular-nums">
                {compte}
              </span>
            )}
          </Link>
        ))}
      </nav>
      <div className="mt-auto">
        <ActiveGrantNotice establishmentId={establishment.id} compact />
      </div>
    </div>
  )
}
