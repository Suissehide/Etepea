import type { QueryClient } from '@tanstack/react-query'
import { QueryClientProvider } from '@tanstack/react-query'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import dayjs from 'dayjs'
import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'

import { registerStaleTenantHandler } from './api/fetchWithAuth.ts'
import RootLayout from './components/root.layout.tsx'
import {
  SqueletteApplication,
  SqueletteRoute,
} from './components/ui/skeleton.tsx'
import {
  createTenantQueryClient,
  useTenantQueryClient,
} from './hooks/useTenantSwitch.ts'
import { meQueryOptions } from './queries/useMe.ts'
import { routeTree } from './routeTree.gen.ts'
import { useAuthStore } from './store/useAuthStore.ts'
import type { User } from './types/auth.ts'
import { isTenantRouteStale } from './utils/tenantContext.ts'
import 'dayjs/locale/fr'
import { GlobalStyles, StyledEngineProvider } from '@mui/material'
import { LocalizationProvider } from '@mui/x-date-pickers'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import advancedFormat from 'dayjs/plugin/advancedFormat'
import isoWeek from 'dayjs/plugin/isoWeek'
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter'
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore'
import localizedFormat from 'dayjs/plugin/localizedFormat'
import utc from 'dayjs/plugin/utc'

dayjs.extend(isoWeek)
dayjs.extend(advancedFormat)
dayjs.extend(isSameOrBefore)
dayjs.extend(isSameOrAfter)
dayjs.extend(utc)
dayjs.extend(localizedFormat)
dayjs.locale('fr')

// Premier client : celui d'avant tout contexte. Les suivants sont construits
// par `useTenantQueryClient`, un par couple etablissement/service.
const initialQueryClient = createTenantQueryClient()

// Multi-tenant : un client neuf par couple (`useTenantQueryClient`) et le démontage des écrans par les
// `remountDeps` des deux layouts de tenant. Aucun des deux ne suffit seul, les clés ne portant pas le tenant.
// Pas de `defaultRemountDeps` ici : il remplacerait les deux locaux et rendrait fausse la règle de
// front/CLAUDE.md sur les écrans hors tenant, sans qu'aucun test ne le signale.
const router = createRouter({
  routeTree,
  context: {
    queryClient: initialQueryClient,
    authState: { user: null, isAuthenticated: false },
  },
  defaultPreload: 'intent',
  // Chaque écran rend sa propre coquille : le squelette d'attente la dessine entière.
  defaultPendingComponent: SqueletteRoute,
  defaultPendingMs: 150,
})

// Register the router instance for type safety
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// Le 404 neutre du back ne dit pas si l'arbre des appartenances est périmé : on le recharge et on
// revérifie le couple de l'URL en échec. Navigation seulement si ce couple a disparu.
// Ici plutôt que dans fetchWithAuth.ts, pour ne pas le lier au routeur. Le client est lu au
// déclenchement, car un client neuf est construit à chaque changement de contexte.
registerStaleTenantHandler(async (pathname) => {
  const queryClient = router.options.context?.queryClient
  if (!queryClient) {
    return
  }

  let user: User
  try {
    // `staleTime: 0` force un aller-retour reseau : `invalidateQueries` ne
    // rend pas la donnee fraiche en valeur de retour pour une requete sans
    // observateur actif, et relire le cache a la main (`getQueryData`) est
    // interdit hors des deux emplacements nommes dans
    // `useTenantSwitch.ts`/`useSlot.ts` (`lecture-directe-du-cache.test.ts`).
    user = await queryClient.fetchQuery({ ...meQueryOptions, staleTime: 0 })
  } catch {
    // Session expiree ou back injoignable : sans arbre frais, on ne peut pas
    // confirmer que le couple vise a disparu. On ne navigue pas sur un
    // simple doute — `fetchWithAuth` a deja son propre traitement du 401.
    return
  }

  if (isTenantRouteStale(user, pathname)) {
    void router.navigate({ to: '/choose-context' })
  }
})

// Après un déploiement, les morceaux JS de l'ancien build n'existent plus : on recharge, au plus une fois par minute.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('preloadErrorReload') ?? 0)
  if (Date.now() - last < 60_000) {
    return
  }
  sessionStorage.setItem('preloadErrorReload', String(Date.now()))
  event.preventDefault()
  window.location.reload()
})

const rootElement = document.getElementById('root')
if (rootElement) {
  const root = ReactDOM.createRoot(rootElement)
  root.render(
    <StrictMode>
      <StyledEngineProvider enableCssLayer>
        <App />
      </StyledEngineProvider>
    </StrictMode>,
  )
}

// Detient le client courant. Il est expose a la fois au fournisseur de
// requetes et au contexte du routeur : la garde de `_authenticated` s'en sert
// pour `ensureQueryData`, et lire l'ancien client la ferait travailler dans
// un cache devenu inerte.
function App() {
  const queryClient = useTenantQueryClient(initialQueryClient)

  return (
    <QueryClientProvider client={queryClient}>
      <RootLayout>
        <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="fr">
          <AppRoutes queryClient={queryClient} />
          <GlobalStyles styles="@layer theme, base, mui, components, utilities;" />
          <ReactQueryDevtools initialIsOpen={false} position={'right'} />
        </LocalizationProvider>
      </RootLayout>
    </QueryClientProvider>
  )
}

function AppRoutes({ queryClient }: { queryClient: QueryClient }) {
  const user = useAuthStore((state) => state.user)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const isInitialLoading = useAuthStore((state) => state.isInitialLoading)

  const authState = { user, isAuthenticated }

  if (isInitialLoading) {
    return <SqueletteApplication />
  }

  return <RouterProvider router={router} context={{ queryClient, authState }} />
}
