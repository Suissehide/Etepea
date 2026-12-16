import { Card } from '@etepea/ui/card'
import { EtatVide } from '@etepea/ui/etatVide'
import { PageEntete } from '@etepea/ui/page'
import { ChevronLeft } from 'lucide-react'
import {
  type AnchorHTMLAttributes,
  createContext,
  type ReactNode,
  useContext,
} from 'react'

import type { Me } from './api'
import { dateParts } from './dates'
import { navigate } from './router'

// Lien interne : navigation sans rechargement, mais Ctrl/Cmd-clic garde son sens.
export const Lien = ({
  to,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
  <a
    href={to}
    onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) {
        return
      }
      e.preventDefault()
      navigate(to)
    }}
    {...props}
  />
)

// Numéro du service, posé par le cadre à droite du titre des pages (ordinateur).
export const ContactService = createContext<ReactNode>(null)

export const Ecran = ({
  titre,
  surtitre,
  retour,
  actions,
  children,
}: {
  titre: ReactNode
  surtitre?: ReactNode
  retour?: { to: string; label: string }
  actions?: ReactNode
  children: ReactNode
}) => (
  <div className="flex flex-col gap-5 md:gap-4">
    {retour && (
      <Lien
        className="-mb-2 flex items-center gap-1 self-start font-semibold text-primary"
        to={retour.to}
      >
        <ChevronLeft aria-hidden className="size-5" />
        {retour.label}
      </Lien>
    )}
    <div className="flex flex-col gap-1">
      {surtitre && (
        <p className="font-semibold text-[14px] text-text-light uppercase tracking-wide">
          {surtitre}
        </p>
      )}
      <PageEntete titre={titre}>
        <EnteteDroite actions={actions} />
      </PageEntete>
    </div>
    {children}
  </div>
)

const EnteteDroite = ({ actions }: { actions?: ReactNode }) => {
  const contact = useContext(ContactService)
  return actions || contact ? (
    <div className="flex flex-wrap items-center gap-4">
      {actions}
      {contact}
    </div>
  ) : null
}

export const ErrorText = ({ error }: { error: unknown }) =>
  error ? (
    <p className="font-medium text-red-700" role="alert">
      {error instanceof Error ? error.message : 'Une erreur est survenue.'}
    </p>
  ) : null

export const Loading = () => <EtatVide>Chargement…</EtatVide>

// Tuile « jeu. 10 déc. » des séances.
export const DateTuile = ({ iso }: { iso: string }) => {
  const { weekday, day, month } = dateParts(iso)
  return (
    <span className="flex w-16 shrink-0 flex-col items-center gap-0.5 rounded-lg bg-primary/10 py-2 text-primary">
      <span className="font-semibold text-[13px] uppercase leading-none">
        {weekday}
      </span>
      <span className="font-bold text-xl leading-none confort:text-[26px]">
        {day}
      </span>
      <span className="text-[13px] leading-none">{month}</span>
    </span>
  )
}

// Un bloc de la page : titre, puis son contenu (maquettes 38l, 37v).
export const Bloc = ({
  titre,
  danger = false,
  children,
}: {
  titre: string
  danger?: boolean
  children: ReactNode
}) => (
  <Card className={`flex flex-col gap-3 ${danger ? 'border-red-200' : ''}`}>
    <h2
      className={`m-0 font-bold text-base confort:text-[19px] ${danger ? 'text-red-800' : ''}`}
    >
      {titre}
    </h2>
    {children}
  </Card>
)

// Celles du proche connecté, sinon celles du patient.
export const initiales = (me: Me) =>
  (me.proche
    ? me.proche.name
        .split(/\s+/)
        .slice(0, 2)
        .map((m) => m[0] ?? '')
        .join('')
    : `${me.firstName[0] ?? ''}${me.lastName[0] ?? ''}`
  ).toUpperCase()
