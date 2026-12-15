import { useQuery } from '@tanstack/react-query'
import { CalendarDays, FileText, House, Route, UserRound } from 'lucide-react'

import { ApiError, json, ME_KEY, type Me } from './api'
import { navigate, usePath } from './router'
import { Agenda } from './screens/Agenda'
import { Documents } from './screens/Documents'
import { Home } from './screens/Home'
import { Invitation } from './screens/Invitation'
import { Login } from './screens/Login'
import { Parcours } from './screens/Parcours'
import { Profile } from './screens/Profile'
import { SeanceDetail } from './screens/SeanceDetail'
import { Terms } from './screens/Terms'
import { ErrorText, Loading, Page } from './ui'

const TABS = [
  { to: '/', label: 'Accueil', Icon: House },
  { to: '/agenda', label: 'Agenda', Icon: CalendarDays },
  { to: '/parcours', label: 'Parcours', Icon: Route },
  { to: '/documents', label: 'Documents', Icon: FileText },
  { to: '/profil', label: 'Profil', Icon: UserRound },
]

const DemoBanner = () =>
  import.meta.env.VITE_ENVIRONMENT === 'demo' ? (
    <div className="bg-warning px-4 py-2 text-center font-semibold text-white">
      Démonstration : aucune donnée réelle
    </div>
  ) : null

const TabBar = ({ path }: { path: string }) => (
  <nav className="fixed inset-x-0 bottom-0 border-border border-t bg-white pb-[env(safe-area-inset-bottom)]">
    <ul className="mx-auto flex max-w-xl">
      {TABS.map(({ to, label, Icon }) => {
        const active =
          to === '/'
            ? path === '/'
            : path.startsWith(to) ||
              (to === '/agenda' && path.startsWith('/seance'))
        return (
          <li className="flex-1" key={to}>
            <a
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[64px] flex-col items-center justify-center gap-1 text-sm ${active ? 'font-semibold text-primary' : 'text-muted-foreground'}`}
              href={to}
              onClick={(e) => {
                e.preventDefault()
                navigate(to)
              }}
            >
              <Icon aria-hidden size={24} />
              {label}
            </a>
          </li>
        )
      })}
    </ul>
  </nav>
)

const Routes = ({ path, me }: { path: string; me: Me }) => {
  if (path === '/agenda') return <Agenda />
  if (path.startsWith('/seance/'))
    return <SeanceDetail id={decodeURIComponent(path.slice(8))} me={me} />
  if (path === '/parcours') return <Parcours />
  if (path === '/documents') return <Documents />
  if (path === '/profil') return <Profile me={me} />
  return <Home me={me} />
}

const Authenticated = ({ path }: { path: string }) => {
  const me = useQuery({ queryKey: ME_KEY, queryFn: () => json<Me>('/me') })

  if (me.isPending)
    return (
      <Page title="Mon espace">
        <Loading />
      </Page>
    )
  if (me.error instanceof ApiError && me.error.status === 401) return <Login />
  if (me.error)
    return (
      <Page title="Mon espace">
        <ErrorText error={me.error} />
      </Page>
    )
  if (!me.data.termsAcceptedAt) return <Terms />

  return (
    <>
      <Routes me={me.data} path={path} />
      <TabBar path={path} />
    </>
  )
}

export const App = () => {
  const path = usePath()
  return (
    <>
      <DemoBanner />
      {path === '/i' ? <Invitation /> : <Authenticated path={path} />}
    </>
  )
}
