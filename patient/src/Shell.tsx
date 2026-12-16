import { variablesEspacePatient } from '@etepea/ui/couleursEspacePatient'
import { classeSection } from '@etepea/ui/lienSection'
import { LogoMark } from '@etepea/ui/logo'
import { Pastille } from '@etepea/ui/pastille'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, FileText, House, Phone, Route } from 'lucide-react'
import { type ReactNode, useLayoutEffect } from 'react'

import { json, type Me } from './api'
import { ContactService, initiales, Lien } from './ui'

const SECTIONS = [
  { to: '/', label: 'Accueil', Icone: House },
  { to: '/agenda', label: 'Agenda', Icone: CalendarDays, scope: 'agenda' },
  { to: '/parcours', label: 'Parcours', Icone: Route, scope: 'agenda' },
  { to: '/documents', label: 'Documents', Icone: FileText, scope: 'documents' },
] as const

// Un proche ne voit que les sections que le patient lui a ouvertes (MDS-91).
const sectionsDe = (me: Me) =>
  SECTIONS.filter(
    (s) => !(me.proche && 'scope' in s) || me.proche.scopes.includes(s.scope),
  )

const actif = (to: string, path: string) =>
  to === '/'
    ? path === '/'
    : path.startsWith(to) || (to === '/agenda' && path.startsWith('/seance'))

// Le service mis en avant : celui qui a un numéro, sinon le premier.
export const serviceDe = (me: Me) =>
  me.services.find((s) => s.phone) ?? me.services[0]

// Sur ordinateur, le cadre et la densité de l'app soignant ; sur téléphone, la densité confort (MDS-100).
const ECRAN_LARGE = '(min-width: 768px)'
const useDensiteSelonEcran = () =>
  useLayoutEffect(() => {
    const ecran = window.matchMedia(ECRAN_LARGE)
    const racine = document.documentElement
    const appliquer = () => {
      if (ecran.matches) {
        delete racine.dataset.densite
      } else {
        racine.dataset.densite = 'confort'
      }
    }
    appliquer()
    ecran.addEventListener('change', appliquer)
    // Hors du cadre (connexion, invitation), la densité confort revient.
    return () => {
      ecran.removeEventListener('change', appliquer)
      racine.dataset.densite = 'confort'
    }
  }, [])

// La couleur choisie par le service remplace le bleu Etepea tant que le cadre est affiché.
const useCouleurDuService = (couleur: string | null | undefined) =>
  useLayoutEffect(() => {
    const racine = document.documentElement
    const variables = couleur ? variablesEspacePatient(couleur) : {}
    for (const [nom, valeur] of Object.entries(variables)) {
      racine.style.setProperty(nom, valeur)
    }
    return () => {
      for (const nom of Object.keys(variables)) {
        racine.style.removeProperty(nom)
      }
    }
  }, [couleur])

// Le logo du service s'il en a un, sinon les initiales de l'établissement.
const Marque = ({ me, className }: { me: Me; className?: string }) => {
  const service = serviceDe(me)
  const logo = useQuery({
    queryKey: ['logo', service?.id, service?.logoId],
    queryFn: () =>
      json<{ mimeType: string; base64: string }>(
        `/services/${service?.id}/logo`,
      ),
    enabled: Boolean(service?.logoId),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  })
  if (logo.data) {
    return (
      <img
        alt=""
        className={`shrink-0 rounded-md bg-white object-contain ${className ?? 'size-7 confort:size-11 confort:rounded-lg'}`}
        src={`data:${logo.data.mimeType};base64,${logo.data.base64}`}
      />
    )
  }
  return (
    <Pastille
      className={className}
      id={me.establishmentName}
      nom={me.establishmentName}
    />
  )
}

const Avatar = ({ me, path }: { me: Me; path: string }) => (
  <Lien
    aria-current={path === '/profil' ? 'page' : undefined}
    aria-label="Mon profil"
    className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-bold text-primary text-sm outline-none hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:ring-2 aria-[current=page]:ring-primary confort:size-11 confort:text-[15px]"
    to="/profil"
  >
    {initiales(me)}
  </Lien>
)

// Sur ordinateur, le profil est une entrée du rail comme les autres : initiales et libellé (maquette 43b).
const EntreeProfil = ({ me, path }: { me: Me; path: string }) => (
  <Lien
    aria-current={path === '/profil' ? 'page' : undefined}
    className={`${classeSection(path === '/profil')} h-[60px] w-[60px]`}
    to="/profil"
  >
    <span
      aria-hidden
      className={`flex size-[26px] items-center justify-center rounded-full font-bold text-[11px] ${path === '/profil' ? 'bg-primary text-white' : 'bg-primary/10 text-primary'}`}
    >
      {initiales(me)}
    </span>
    Profil
  </Lien>
)

const Sections = ({
  me,
  path,
  className,
}: {
  me: Me
  path: string
  className: string
}) =>
  sectionsDe(me).map(({ to, label, Icone }) => (
    <Lien
      aria-current={actif(to, path) ? 'page' : undefined}
      className={`${classeSection(actif(to, path))} ${className}`}
      key={to}
      to={to}
    >
      <Icone aria-hidden className="size-[22px] confort:size-6" />
      {label}
    </Lien>
  ))

// Même rail que l'app soignant : logo, établissement, sections, compte en bas.
const Rail = ({ me, path }: { me: Me; path: string }) => (
  <nav
    aria-label="Sections"
    className="fixed inset-y-0 left-0 hidden w-[76px] flex-col items-center gap-1.5 border-border border-r bg-white py-3 md:flex"
  >
    <h2 className="mb-1">
      <span className="sr-only">etepea</span>
      <Lien className="block p-1" title="Accueil" to="/">
        <LogoMark className="size-7 text-foreground" />
      </Lien>
    </h2>
    <span className="mb-2" title={me.establishmentName}>
      <Marque className="h-11 w-11 rounded-xl text-[15px]" me={me} />
    </span>
    <Sections className="h-[60px] w-[60px]" me={me} path={path} />
    <div className="mt-auto">
      <EntreeProfil me={me} path={path} />
    </div>
  </nav>
)

// Numéro du service, à droite du titre de chaque page (ordinateur).
const Contact = ({ me }: { me: Me }) => {
  const service = serviceDe(me)
  if (!service?.phone) {
    return null
  }
  return (
    <p className="hidden items-center gap-1.5 text-[13px] text-text-light md:flex">
      <Phone aria-hidden className="size-3.5" />
      {service.name} ·
      <a
        className="font-semibold text-foreground"
        href={`tel:${service.phone.replace(/\s/g, '')}`}
      >
        {service.phone}
      </a>
      {service.hours && <span>· {service.hours}</span>}
    </p>
  )
}

const TeteMobile = ({ me, path }: { me: Me; path: string }) => {
  const service = serviceDe(me)
  return (
    <header className="sticky top-0 z-10 flex items-center gap-3 border-border border-b bg-white px-4 py-3 md:hidden">
      <Marque me={me} />
      <p className="flex min-w-0 flex-1 flex-col leading-tight">
        <strong className="truncate">{me.establishmentName}</strong>
        {service && (
          <span className="truncate text-[14px] text-text-light">
            {service.name}
          </span>
        )}
      </p>
      <Avatar me={me} path={path} />
    </header>
  )
}

const BarreMobile = ({ me, path }: { me: Me; path: string }) => (
  <nav
    aria-label="Sections"
    style={{
      gridTemplateColumns: `repeat(${sectionsDe(me).length}, minmax(0, 1fr))`,
    }}
    className="fixed inset-x-0 bottom-0 z-10 grid gap-1 border-border border-t bg-white px-2 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+6px)] md:hidden"
  >
    <Sections className="h-[60px]" me={me} path={path} />
  </nav>
)

export const Shell = ({
  me,
  path,
  children,
}: {
  me: Me
  path: string
  children: ReactNode
}) => {
  useDensiteSelonEcran()
  useCouleurDuService(serviceDe(me)?.color)
  return (
    <div className="min-h-dvh md:bg-white md:pl-[76px] md:text-sm md:leading-normal">
      <Rail me={me} path={path} />
      <TeteMobile me={me} path={path} />
      <ContactService.Provider value={<Contact me={me} />}>
        <main className="w-full px-4 pt-5 pb-28 md:px-6 md:pt-5 md:pb-10">
          {me.proche && (
            <p className="mb-4 rounded-lg bg-primary/10 px-3 py-2 font-semibold text-primary">
              Espace de {me.firstName} {me.lastName}
            </p>
          )}
          {children}
        </main>
      </ContactService.Provider>
      <BarreMobile me={me} path={path} />
    </div>
  )
}
