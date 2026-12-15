import { EtatVide } from '@etepea/ui/etatVide'
import { useQuery } from '@tanstack/react-query'

import { ApiError, json, ME_KEY, type Me } from './api'
import { usePath } from './router'
import { Shell } from './Shell'
import { Agenda } from './screens/Agenda'
import { Documents } from './screens/Documents'
import { Home } from './screens/Home'
import { Invitation } from './screens/Invitation'
import { Login } from './screens/Login'
import { Parcours } from './screens/Parcours'
import { Profile } from './screens/Profile'
import { SeanceDetail } from './screens/SeanceDetail'
import { Terms } from './screens/Terms'
import { ErrorText } from './ui'

const DemoBanner = () =>
  import.meta.env.VITE_ENVIRONMENT === 'demo' ? (
    <div className="bg-a-saisir px-4 py-2 text-center font-semibold text-white">
      Démonstration : aucune donnée réelle
    </div>
  ) : null

const Routes = ({ path, me }: { path: string; me: Me }) => {
  if (path === '/agenda') {
    return <Agenda />
  }
  if (path.startsWith('/seance/')) {
    return <SeanceDetail id={decodeURIComponent(path.slice(8))} me={me} />
  }
  if (path === '/parcours') {
    return <Parcours />
  }
  if (path === '/documents') {
    return <Documents />
  }
  if (path === '/profil') {
    return <Profile me={me} />
  }
  return <Home me={me} />
}

const Authenticated = ({ path }: { path: string }) => {
  const me = useQuery({ queryKey: ME_KEY, queryFn: () => json<Me>('/me') })

  if (me.isPending) {
    return (
      <div className="flex min-h-dvh">
        <EtatVide variante="zone">Chargement…</EtatVide>
      </div>
    )
  }
  if (me.error instanceof ApiError && me.error.status === 401) {
    return <Login />
  }
  if (me.error) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <ErrorText error={me.error} />
      </div>
    )
  }
  if (!me.data.termsAcceptedAt) {
    return <Terms />
  }
  return (
    <Shell me={me.data} path={path}>
      <Routes me={me.data} path={path} />
    </Shell>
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
