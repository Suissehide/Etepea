import { classeSection } from '@etepea/ui/lienSection'
import { Pastille } from '@etepea/ui/pastille'
import { CalendarDays, FileText, House, Phone, Route } from 'lucide-react'
import type { ReactNode } from 'react'

import type { Me } from './api'
import { Lien } from './ui'

const SECTIONS = [
  { to: '/', label: 'Accueil', Icone: House },
  { to: '/agenda', label: 'Agenda', Icone: CalendarDays },
  { to: '/parcours', label: 'Parcours', Icone: Route },
  { to: '/documents', label: 'Documents', Icone: FileText },
]

const actif = (to: string, path: string) =>
  to === '/'
    ? path === '/'
    : path.startsWith(to) || (to === '/agenda' && path.startsWith('/seance'))

// Le service mis en avant : celui qui a un numéro, sinon le premier.
export const serviceDe = (me: Me) =>
  me.services.find((s) => s.phone) ?? me.services[0]

const Avatar = ({ me, path }: { me: Me; path: string }) => (
  <Lien
    aria-current={path === '/profil' ? 'page' : undefined}
    aria-label="Mon profil"
    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 font-bold text-[15px] text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:ring-2 aria-[current=page]:ring-primary"
    to="/profil"
  >
    {`${me.firstName[0] ?? ''}${me.lastName[0] ?? ''}`.toUpperCase()}
  </Lien>
)

const Sections = ({ path, className }: { path: string; className: string }) =>
  SECTIONS.map(({ to, label, Icone }) => (
    <Lien
      aria-current={actif(to, path) ? 'page' : undefined}
      className={`${classeSection(actif(to, path))} ${className}`}
      key={to}
      to={to}
    >
      <Icone aria-hidden className="size-6" />
      {label}
    </Lien>
  ))

const Rail = ({ me, path }: { me: Me; path: string }) => (
  <nav
    aria-label="Sections"
    className="fixed inset-y-0 left-0 hidden w-24 flex-col items-center gap-2 border-border border-r bg-white py-4 md:flex"
  >
    <Pastille id={me.establishmentName} nom={me.establishmentName} />
    <div className="mt-4 flex flex-col gap-2">
      <Sections className="h-[68px] w-[80px]" path={path} />
    </div>
    <div className="mt-auto">
      <Avatar me={me} path={path} />
    </div>
  </nav>
)

const Bandeau = ({ me }: { me: Me }) => {
  const service = serviceDe(me)
  return (
    <header className="hidden min-h-16 items-center justify-between gap-4 border-border border-b bg-white px-8 md:flex">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <strong>{me.establishmentName}</strong>
        {service && (
          <span className="text-[15px] text-text-light">{service.name}</span>
        )}
      </p>
      {service?.phone && (
        <p className="flex items-center gap-2 text-[15px] text-text-light">
          <Phone aria-hidden className="size-5 text-primary" />
          <a
            className="font-bold text-[17px] text-foreground"
            href={`tel:${service.phone.replace(/\s/g, '')}`}
          >
            {service.phone}
          </a>
          {service.hours}
        </p>
      )}
    </header>
  )
}

const TeteMobile = ({ me, path }: { me: Me; path: string }) => {
  const service = serviceDe(me)
  return (
    <header className="sticky top-0 z-10 flex items-center gap-3 border-border border-b bg-white px-4 py-3 md:hidden">
      <Pastille id={me.establishmentName} nom={me.establishmentName} />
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

const BarreMobile = ({ path }: { path: string }) => (
  <nav
    aria-label="Sections"
    className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 gap-1 border-border border-t bg-white px-2 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+6px)] md:hidden"
  >
    <Sections className="h-[60px]" path={path} />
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
}) => (
  <div className="min-h-dvh md:pl-24">
    <Rail me={me} path={path} />
    <Bandeau me={me} />
    <TeteMobile me={me} path={path} />
    <main className="mx-auto w-full max-w-[1120px] px-4 pt-5 pb-28 md:px-10 md:pt-9 md:pb-12">
      {children}
    </main>
    <BarreMobile path={path} />
  </div>
)
