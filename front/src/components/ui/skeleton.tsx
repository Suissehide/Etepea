import { useRouterState } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { cn } from '../../libs/utils.ts'

// Mêmes mesures que les écrans réels ; index.html recopie celui de l'agenda (page d'accueil).
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('rounded-md bg-border animate-pulse', className)}
    />
  )
}

function Chargement({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div role="status" aria-label="Chargement" className={className}>
      {children}
    </div>
  )
}

const suite = (n: number) => Array.from({ length: n }, (_, i) => i)
// Largeurs variées : un bloc uniforme se lit comme une erreur d'affichage.
const LARGEURS = ['w-3/4', 'w-1/2', 'w-2/3', 'w-5/12', 'w-7/12']
const largeur = (n: number) => LARGEURS[n % LARGEURS.length]

export function SqueletteLignes({ lignes = 5 }: { lignes?: number }) {
  return (
    <Chargement className="flex flex-col gap-3 py-2">
      {suite(lignes).map((n) => (
        <Skeleton key={n} className={cn('h-4', largeur(n))} />
      ))}
    </Chargement>
  )
}

// Tableau de ReactTable : en-tête de 40 px, lignes de 41 px, bordure arrondie.
export function SqueletteTableau({
  colonnes = 5,
  lignes = 10,
  className,
}: {
  colonnes?: number
  lignes?: number
  className?: string
}) {
  return (
    <Chargement
      className={cn(
        'flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border-dark',
        className,
      )}
    >
      <div className="flex h-10 shrink-0 items-center gap-6 border-b border-border-dark px-4">
        {suite(colonnes).map((c) => (
          <Skeleton key={c} className="h-3 w-16 flex-1" />
        ))}
      </div>
      {suite(lignes).map((l) => (
        <div
          key={l}
          className="flex h-[41px] shrink-0 items-center gap-6 border-b border-border px-4"
        >
          {suite(colonnes).map((c) => (
            <div key={c} className="flex-1">
              <Skeleton className={cn('h-3.5', largeur(l + c))} />
            </div>
          ))}
        </div>
      ))}
    </Chargement>
  )
}

function Titre({ sousTitre }: { sousTitre?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Skeleton className="h-7 w-48" />
      {sousTitre && <Skeleton className="h-4 w-64" />}
    </div>
  )
}

function Carte({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-xl border border-border p-4',
        className,
      )}
    >
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-8 w-24" />
      <Skeleton className="h-3 w-56 max-w-full" />
    </div>
  )
}

// Corps de l'écran Activité, sous ses filtres.
export function SqueletteCartes() {
  return (
    <Chargement className="flex flex-col gap-3">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-3">
        <Carte />
        <Carte />
        <Carte />
      </div>
      <div className="flex h-64 flex-col gap-3 rounded-xl border border-border p-4">
        <Skeleton className="h-4 w-48" />
        <div className="flex flex-1 items-end gap-3">
          {[60, 80, 45, 70, 90, 55, 75, 40, 85, 65, 50, 30].map((h) => (
            <div
              key={h}
              className="flex flex-1 animate-pulse rounded-t-md bg-border"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </div>
    </Chargement>
  )
}

// Corps d'un jeu d'indicateurs : avancement, puis sections numérotées.
export function SqueletteSections() {
  return (
    <Chargement className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-xl border border-border p-4">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-2.5 w-1/2 rounded-full" />
      </div>
      {[3, 2].map((lignes) => (
        <div key={lignes} className="rounded-xl border border-border">
          <div className="flex h-11 items-center justify-between border-b border-border px-4">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-20" />
          </div>
          {suite(lignes).map((n) => (
            <div key={n} className="flex items-center gap-4 px-4 py-5">
              <Skeleton className="h-3.5 w-8" />
              <Skeleton className={cn('h-3.5', largeur(n))} />
              <Skeleton className="ml-auto h-5 w-10" />
            </div>
          ))}
        </div>
      ))}
    </Chargement>
  )
}

export function SqueletteCartesRoles() {
  return (
    <Chargement className="flex flex-col gap-2">
      {suite(5).map((n) => (
        <div
          key={n}
          className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2.5"
        >
          <div className="flex justify-between">
            <Skeleton className={cn('h-4', largeur(n))} />
            <Skeleton className="h-3 w-14" />
          </div>
          <Skeleton className="h-1.5 w-1/2 rounded-full" />
        </div>
      ))}
    </Chargement>
  )
}

// Barre d'outils des écrans à date : flèches, « Aujourd'hui », période, puis actions ; passe à la ligne sur mobile.
function BarreDate() {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      <Skeleton className="size-9" />
      <Skeleton className="h-9 w-24" />
      <Skeleton className="size-9" />
      <Skeleton className="h-6 w-56" />
      <Skeleton className="h-9 w-28 md:ml-auto" />
      <Skeleton className="h-9 w-32" />
    </div>
  )
}

function ContenuAgenda() {
  return (
    <>
      <BarreDate />
      <SqueletteTableau colonnes={6} lignes={12} className="mt-4" />
    </>
  )
}

function ContenuCalendrier() {
  return (
    <>
      <BarreDate />
      <div className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border">
        <div className="flex h-10 shrink-0 border-b border-border pl-12">
          {suite(5).map((j) => (
            <div key={j} className="flex flex-1 items-center justify-center">
              <Skeleton className="h-3 w-12" />
            </div>
          ))}
        </div>
        {suite(12).map((h) => (
          <div
            key={h}
            className="flex h-11 shrink-0 items-start border-b border-border"
          >
            <div className="flex w-12 justify-center pt-1">
              <Skeleton className="h-2.5 w-6" />
            </div>
            {suite(5).map((j) => (
              <div key={j} className="h-full flex-1 border-l border-border" />
            ))}
          </div>
        ))}
      </div>
    </>
  )
}

// Liste des patients sous son titre : filtres, export, tableau. ReactTable porte les filtres, ils manquent tant qu'il n'est pas monté.
export function SqueletteListePatients() {
  return (
    <Chargement className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap gap-2">
        <Skeleton className="h-9 w-full md:w-72" />
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-28 md:ml-auto" />
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="mt-4 flex h-7 shrink-0 justify-end">
        <Skeleton className="size-7" />
      </div>
      <SqueletteTableau className="mt-4" />
    </Chargement>
  )
}

function ContenuPatients() {
  return (
    <>
      <Titre />
      <div className="mt-5 flex min-h-0 flex-1 flex-col">
        <SqueletteListePatients />
      </div>
    </>
  )
}

function ContenuSuivi() {
  return (
    <>
      <BarreDate />
      <SqueletteTableau className="mt-4" colonnes={12} lignes={14} />
    </>
  )
}

// Écrans de réglages et d'administration : titre, action à droite, tableau.
function ContenuListe() {
  return (
    <>
      <div className="flex shrink-0 items-center justify-between">
        <Titre />
        <Skeleton className="h-9 w-28" />
      </div>
      <SqueletteTableau className="mt-5" />
    </>
  )
}

function ContenuActivite() {
  return (
    <div className="flex flex-col gap-4">
      <Titre sousTitre />
      <div className="flex gap-2">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="hidden h-9 w-28 sm:block" />
        <Skeleton className="hidden h-9 w-36 sm:block" />
      </div>
      <SqueletteCartes />
    </div>
  )
}

function ContenuIndicateurs() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Titre sousTitre />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-9 w-20" />
        </div>
      </div>
      <SqueletteSections />
    </div>
  )
}

function ContenuFichePatient() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <Skeleton className="size-8" />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-60" />
        </div>
        <Skeleton className="ml-auto hidden h-9 w-40 md:block" />
        <Skeleton className="hidden h-9 w-40 md:block" />
      </div>
      <div className="flex gap-6 border-b border-border pb-2.5">
        {suite(4).map((n) => (
          <Skeleton key={n} className="h-4 w-20" />
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {[0, 1].map((n) => (
          <div key={n} className="flex flex-col gap-3">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  )
}

function ContenuRoles() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5">
      <div className="flex justify-between">
        <Titre />
        <Skeleton className="h-9 w-32" />
      </div>
      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[280px_1fr]">
        <SqueletteCartesRoles />
        <SqueletteTableau colonnes={3} className="hidden md:flex" />
      </div>
    </div>
  )
}

function Connexion() {
  return (
    <Chargement className="flex h-dvh items-center justify-center bg-white p-4">
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-border p-6">
        <Skeleton className="mx-auto h-8 w-32" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    </Chargement>
  )
}

// Panneau de gauche, tel que chaque section le remplit.
type Panneau = 'calendrier' | 'actions' | 'pilotage' | 'reglages' | 'planning'

function ActionsRapides() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
    </div>
  )
}

function ContenuPanneau({ panneau }: { panneau: Panneau }) {
  if (panneau === 'calendrier') {
    return (
      <>
        <ActionsRapides />
        <div className="flex flex-col gap-2 pt-2">
          <Skeleton className="h-4 w-28" />
          <div className="grid grid-cols-7 gap-1.5">
            {suite(35).map((n) => (
              <Skeleton key={n} className="h-6" />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2.5 pt-2">
          <Skeleton className="h-4 w-24" />
          {suite(5).map((n) => (
            <div key={n} className="flex items-center gap-2">
              <Skeleton className="size-4 rounded" />
              <Skeleton className={cn('h-3.5', largeur(n))} />
            </div>
          ))}
        </div>
      </>
    )
  }
  if (panneau === 'actions') {
    return <ActionsRapides />
  }
  if (panneau === 'pilotage') {
    return (
      <>
        <ActionsRapides />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="mt-10 h-3 w-16" />
        {suite(4).map((n) => (
          <Skeleton key={n} className="h-8 w-full" />
        ))}
      </>
    )
  }
  if (panneau === 'planning') {
    return (
      <>
        <Skeleton className="h-9 w-full" />
        {suite(6).map((n) => (
          <Skeleton key={n} className={cn('h-7', largeur(n))} />
        ))}
      </>
    )
  }
  return (
    <>
      {[4, 5, 2].map((items) => (
        <div key={items} className="flex flex-col gap-3 pt-2">
          <Skeleton className="h-3 w-24" />
          {suite(items).map((n) => (
            <div key={n} className="flex flex-col gap-1">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className={cn('h-3', largeur(n))} />
            </div>
          ))}
        </div>
      ))}
    </>
  )
}

interface Disposition {
  panneau: Panneau | null
  contenu: ReactNode
}

// Écran visé d'après son chemin : `/e/:e/s/:s/<section>/…`, `/e/:e/admin/…`, `/super-admin/…`.
export function dispositionDe(chemin: string): Disposition | 'connexion' {
  if (chemin.startsWith('/auth')) {
    return 'connexion'
  }
  const service = chemin.match(/^\/e\/[^/]+\/s\/[^/]+\/?(.*)$/)
  if (!service) {
    // Agenda par défaut : la racine et les anciens chemins y mènent.
    return chemin === '/' || chemin.startsWith('/agenda')
      ? { panneau: 'calendrier', contenu: <ContenuAgenda /> }
      : { panneau: null, contenu: <ContenuListe /> }
  }
  const [section = '', id, suiteChemin] = service[1].split('/')
  switch (section) {
    case '':
    case 'agenda':
      return { panneau: 'calendrier', contenu: <ContenuAgenda /> }
    case 'dashboard':
      return { panneau: 'calendrier', contenu: <ContenuCalendrier /> }
    case 'planning':
      return { panneau: 'planning', contenu: <ContenuCalendrier /> }
    case 'patient':
      return {
        panneau: 'actions',
        contenu:
          id && !suiteChemin ? <ContenuFichePatient /> : <ContenuPatients />,
      }
    case 'suivi':
      return { panneau: 'actions', contenu: <ContenuSuivi /> }
    case 'activite':
    case 'occupation-salles':
      return { panneau: 'pilotage', contenu: <ContenuActivite /> }
    case 'indicateurs':
      return id
        ? { panneau: 'pilotage', contenu: <ContenuIndicateurs /> }
        : { panneau: 'reglages', contenu: <ContenuListe /> }
    case 'roles':
      return { panneau: 'reglages', contenu: <ContenuRoles /> }
    default:
      return { panneau: 'reglages', contenu: <ContenuListe /> }
  }
}

function Rail() {
  return (
    <div className="hidden w-rail shrink-0 flex-col items-center gap-1.5 border-r border-border py-3 md:flex">
      <Skeleton className="mb-1 size-9" />
      <Skeleton className="mb-2 size-11 rounded-xl" />
      {suite(6).map((n) => (
        <div
          key={n}
          className="flex size-[60px] flex-col items-center justify-center gap-1.5"
        >
          <Skeleton className="size-5" />
          <Skeleton className="h-2 w-10" />
        </div>
      ))}
      <div className="flex-1" />
      <Skeleton className="size-10 rounded-[10px]" />
      <Skeleton className="size-10 rounded-[10px]" />
      <Skeleton className="mt-1 size-10 rounded-xl" />
    </div>
  )
}

// Coquille de l'application : rail et panneau à partir de `md`, barres haute et basse en dessous.
export function SqueletteApplication({
  chemin = window.location.pathname,
}: {
  chemin?: string
}) {
  const disposition = dispositionDe(chemin)
  if (disposition === 'connexion') {
    return <Connexion />
  }
  const { panneau, contenu } = disposition
  return (
    <Chargement className="flex h-dvh flex-col overflow-hidden bg-white">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-2 md:hidden">
        <Skeleton className="size-10 rounded-lg" />
        <Skeleton className="size-7" />
        <Skeleton className="h-4 w-28" />
        <Skeleton className="ml-auto size-10 rounded-[10px]" />
        <Skeleton className="size-10 rounded-xl" />
      </div>
      <div className="flex min-h-0 flex-1">
        <Rail />
        {panneau && (
          <div className="hidden w-panneau shrink-0 flex-col gap-3 overflow-hidden border-r border-border bg-surface-douce px-3 pt-4 md:flex">
            <div className="flex flex-col gap-1.5 pl-1">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-3 w-44" />
            </div>
            <ContenuPanneau panneau={panneau} />
            <Skeleton className="mt-auto mb-4 h-24 w-full shrink-0 rounded-[10px]" />
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden px-3 py-3 md:px-6 md:py-5">
          {contenu}
        </div>
      </div>
      <div className="flex h-16 shrink-0 items-center justify-around border-t border-border px-1 md:hidden">
        {suite(6).map((n) => (
          <div key={n} className="flex flex-col items-center gap-1.5">
            <Skeleton className="size-5" />
            <Skeleton className="h-2 w-10" />
          </div>
        ))}
      </div>
    </Chargement>
  )
}

// En développement, `?squelette` dans l'URL superpose le squelette à l'écran pour comparer.
export function ApercuSquelette() {
  const chemin = useRouterState({ select: (s) => s.location.pathname })
  const actif = useRouterState({
    select: (s) => new URLSearchParams(s.location.searchStr).has('squelette'),
  })
  if (!actif) {
    return null
  }
  return (
    <div className="pointer-events-none fixed inset-0 z-[9999] opacity-50">
      <SqueletteApplication chemin={chemin} />
    </div>
  )
}

// Attente d'une route : le chemin visé, pas celui qu'on quitte.
export function SqueletteRoute() {
  const chemin = useRouterState({ select: (s) => s.location.pathname })
  return <SqueletteApplication chemin={chemin} />
}
