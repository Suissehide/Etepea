import { Button } from '@etepea/ui/button'
import { EtatVide } from '@etepea/ui/etatVide'
import { Toaster } from '@etepea/ui/toaster'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw, WifiOff } from 'lucide-react'

import { ApiError, json, ME_KEY, type Me } from './api'
import { usePath } from './router'
import { Shell } from './Shell'
import { Agenda } from './screens/Agenda'
import { Documents } from './screens/Documents'
import { Home } from './screens/Home'
import { Invitation } from './screens/Invitation'
import { Decor, Login } from './screens/Login'
import { Parcours } from './screens/Parcours'
import { Profile } from './screens/Profile'
import { SeanceDetail } from './screens/SeanceDetail'
import { Terms } from './screens/Terms'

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
      <Decor>
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-red-100 text-red-700">
            <WifiOff aria-hidden="true" className="h-10 w-10" />
          </span>
          <h1 className="m-0 font-bold text-2xl">Votre espace ne répond pas</h1>
          <p className="m-0" role="alert">
            {me.error.message}
          </p>
        </div>
        <Button disabled={me.isFetching} onClick={() => me.refetch()}>
          <RefreshCw aria-hidden="true" />
          Réessayer
        </Button>
      </Decor>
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
      {/* Au-dessus de la barre du bas sur téléphone. */}
      <Toaster className="bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] md:bottom-4" />
    </>
  )
}
