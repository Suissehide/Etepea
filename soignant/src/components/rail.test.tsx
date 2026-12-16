import { initiales } from '@etepea/ui/pastille'
import { LocalizationProvider } from '@mui/x-date-pickers'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { AnyRoute } from '@tanstack/react-router'
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InboxApi } from '@/api/inbox.api.ts'
import { Route as adminRoute } from '@/routes/_authenticated/e/$establishmentId/admin.tsx'
import { Route as serviceRoute } from '@/routes/_authenticated/e/$establishmentId/s/$serviceId.tsx'
import { useAuthStore } from '@/store/useAuthStore.ts'
import { ctxRole, svcRole } from '@/test/roles.ts'
import type { AuthState, TenantContext, User } from '@/types/auth.ts'
import DashboardLayout from './dashboard.layout.tsx'

vi.mock('@/api/inbox.api.ts', () => ({
  InboxApi: {
    tasks: vi.fn(),
    notifications: vi.fn(),
    members: vi.fn(),
    patients: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    createTask: vi.fn(),
    setTaskDone: vi.fn(),
  },
}))

// Reproduit l'enregistrement fait par `main.tsx`, que ce harnais de test ne traverse pas.
dayjs.extend(utc)

beforeEach(() => {
  vi.mocked(InboxApi.tasks).mockReset().mockResolvedValue([])
  vi.mocked(InboxApi.notifications).mockReset().mockResolvedValue([])
})

const utilisateur: User = {
  id: 'u1',
  email: 'a@b.fr',
  firstName: 'Léa',
  lastName: 'Martin',
  isSuperAdmin: false,
  establishments: [
    {
      id: 'e1',
      name: 'CHU',
      role: 'ADMIN',
      services: [{ id: 's1', name: 'Cardio', ...svcRole('COORDINATEUR') }],
    },
  ],
}

// Ce que le store porte sur un ecran hors tenant : le dernier couple visite.
const dernierContexteVisite: TenantContext = {
  establishmentId: 'e1',
  serviceId: 's1',
  establishmentRole: 'ADMIN',
  ...ctxRole('COORDINATEUR'),
}

// Les VRAIS layouts de tenant, avec leur `beforeLoad` et leur `remountDeps`.
const optionsDe = (route: AnyRoute) => route.options

const Ecran = () => (
  <DashboardLayout>
    <p>contenu</p>
  </DashboardLayout>
)

const rootRoute = createRootRouteWithContext<{ authState: AuthState }>()({
  component: () => <Outlet />,
})

const layoutDeService = createRoute({
  getParentRoute: () => rootRoute,
  path: 'e/$establishmentId/s/$serviceId',
  beforeLoad: optionsDe(serviceRoute).beforeLoad,
  remountDeps: optionsDe(serviceRoute).remountDeps,
  component: () => <Outlet />,
})
const ecransDeService = ['dashboard', 'activite', 'planning', 'thematic'].map(
  (path) =>
    createRoute({
      getParentRoute: () => layoutDeService,
      path,
      component: Ecran,
    }),
)
const ecranJeu = createRoute({
  getParentRoute: () => layoutDeService,
  path: 'indicateurs/$setId',
  component: Ecran,
})

const layoutAdmin = createRoute({
  getParentRoute: () => rootRoute,
  path: 'e/$establishmentId/admin',
  beforeLoad: optionsDe(adminRoute).beforeLoad,
  remountDeps: optionsDe(adminRoute).remountDeps,
  component: () => <Outlet />,
})
const ecransAdmin = ['/', 'members'].map((path) =>
  createRoute({ getParentRoute: () => layoutAdmin, path, component: Ecran }),
)

// La plateforme : son layout reel exige le drapeau ; seul le chemin compte pour le rail.
const ecransHorsTenant = [
  'super-admin/users',
  'super-admin/access-log',
  'super-admin/$establishmentId',
  'user/settings',
].map((path) =>
  createRoute({ getParentRoute: () => rootRoute, path, component: Ecran }),
)

const arbre = rootRoute.addChildren([
  layoutDeService.addChildren([...ecransDeService, ecranJeu]),
  layoutAdmin.addChildren(ecransAdmin),
  ...ecransHorsTenant,
])

// Le routeur rend apres son premier chargement : sans l'attendre, une absence serait vraie a vide.
const monter = async (depart: string, user: User = utilisateur) => {
  useAuthStore.setState({ user })
  const router = createRouter({
    routeTree: arbre,
    history: createMemoryHistory({ initialEntries: [depart] }),
    context: { authState: { isAuthenticated: true, user } },
  })
  const rendu = render(
    <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="fr">
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </LocalizationProvider>,
  )
  await act(() => router.load())
  return { router, ...rendu }
}

const rail = () => screen.getByRole('navigation', { name: 'Navigation' })
// Les sections du rail, dans l'ordre (le logo, seul lien titre, a part).
const sections = () =>
  Array.from(rail().querySelectorAll('a:not([title])')).map(
    (lien) => lien.textContent,
  )
const panneau = () => screen.getByRole('region', { name: 'Panneau' })

const avecRoles = (
  establishmentRole: 'ADMIN' | 'MEMBER',
  serviceRole: 'COORDINATEUR' | 'INTERVENANT' | 'LECTURE' | null,
  isSuperAdmin = false,
): User => ({
  ...utilisateur,
  isSuperAdmin,
  establishments: [
    {
      ...(utilisateur.establishments[0] as User['establishments'][number]),
      role: establishmentRole,
      services: serviceRole
        ? [{ id: 's1', name: 'Cardio', ...svcRole(serviceRole) }]
        : [],
    },
  ],
})

// Les jeux du service, dans le desordre et avec un jeu archive : le rail trie et ecarte.
const JEUX = [
  { id: 'q', name: 'Qualité', order: 1, archived: false },
  { id: 'vieux', name: 'Ancienne grille', order: 2, archived: true },
  { id: 'ars', name: 'Grille ARS', order: 0, archived: false },
]

const repondreAvecLesJeux = (jeux: unknown[]) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (input: RequestInfo | URL) =>
        new Response(
          JSON.stringify(
            input.toString().endsWith('/indicator-sets') ? jeux : [],
          ),
          { status: 200 },
        ),
    ),
  )

const lecturesDesJeux = () =>
  (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([url]) =>
    String(url).endsWith('/indicator-sets'),
  )

beforeEach(() => {
  localStorage.clear()
  repondreAvecLesJeux(JEUX)
  useAuthStore.setState({ isAuthenticated: true, context: null })
})

afterEach(() => {
  vi.unstubAllGlobals()
  useAuthStore.setState({ isAuthenticated: false, user: null, context: null })
})

describe('icones Taches et Notifications du rail', () => {
  it('affiche les icones Taches et Notifications hors des layouts de tenant', async () => {
    useAuthStore.setState({ context: dernierContexteVisite })
    await monter('/user/settings')

    expect(
      await within(rail()).findByRole('button', { name: 'Notifications' }),
    ).toBeInTheDocument()
    expect(
      within(rail()).getByRole('button', { name: 'Tâches' }),
    ).toBeInTheDocument()
  })

  it('remonte le bloc au changement de contexte', async () => {
    await monter('/e/e1/s/s1/dashboard')
    await within(rail()).findByRole('button', { name: 'Notifications' })
    const appelsAvant = vi.mocked(InboxApi.notifications).mock.calls.length

    act(() => {
      useAuthStore.setState({
        context: { ...dernierContexteVisite, serviceId: 's2' },
      })
    })

    await waitFor(() => {
      expect(
        vi.mocked(InboxApi.notifications).mock.calls.length,
      ).toBeGreaterThan(appelsAvant)
    })
  })
})

describe('sections du rail', () => {
  it('montre les sections d etablissement a un administrateur sans service', async () => {
    await monter('/e/e1/admin', avecRoles('ADMIN', null))

    await waitFor(() => {
      expect(sections()).toEqual([
        'Résumé',
        'Services',
        'Membres',
        'Accès',
        'Journal',
        'Réglages',
      ])
    })
  })

  it('montre au coordinateur le quotidien, le Pilotage puis les Reglages, rien de l etablissement', async () => {
    await monter('/e/e1/s/s1/dashboard', avecRoles('ADMIN', 'COORDINATEUR'))

    await waitFor(() => {
      expect(sections()).toEqual([
        'Agenda',
        'Dashboard',
        'Patients',
        'Suivi',
        'Pilotage',
        'Réglages',
      ])
    })
    expect(
      within(rail()).getByRole('link', { name: 'Dashboard' }),
    ).toHaveAttribute('aria-current', 'page')
  })

  it('ne montre a l intervenant que les quatre sections du quotidien', async () => {
    await monter('/e/e1/s/s1/dashboard', avecRoles('MEMBER', 'INTERVENANT'))

    await waitFor(() => {
      expect(sections()).toEqual(['Agenda', 'Dashboard', 'Patients', 'Suivi'])
    })
  })

  it('montre les sections de la plateforme a un super-admin', async () => {
    await monter('/super-admin/users', avecRoles('MEMBER', null, true))

    await waitFor(() => {
      expect(sections()).toEqual([
        'Établ.',
        'Comptes',
        'Journaux',
        'Documents',
        'Diagnostics',
      ])
    })
  })

  // `/super-admin/access-log` a la forme de `/super-admin/$establishmentId`.
  it.each([
    ['/super-admin/access-log', 'Journaux'],
    ['/super-admin/e1', 'Établ.'],
  ])('sur %s, seule la section %s est active', async (depart, actif) => {
    await monter(depart, avecRoles('MEMBER', null, true))

    await waitFor(() => {
      expect(
        within(rail())
          .getAllByRole('link', { current: 'page' })
          .map((lien) => lien.textContent),
      ).toEqual([actif])
    })
  })

  // L'invariant : hors tenant, le store porte encore le dernier service visite, et le rail ne
  // doit pas s'en servir.
  it('n affiche aucune section hors des trois echelles, meme avec un service dans le store', async () => {
    useAuthStore.setState({ context: dernierContexteVisite })
    await monter('/user/settings')

    await waitFor(() => {
      expect(within(panneau()).getByText('Mon compte')).toBeVisible()
    })
    const sommaire = within(panneau()).getByRole('navigation', {
      name: 'Mon compte',
    })
    expect(
      within(sommaire)
        .getAllByRole('link')
        .map((lien) => lien.textContent),
    ).toEqual(['Paramètres', 'Notifications'])
    expect(sections()).toEqual([])
    expect(lecturesDesJeux()).toEqual([])
  })
})

describe('section Pilotage', () => {
  it.each(['/e/e1/s/s1/activite', '/e/e1/s/s1/indicateurs/ars'])(
    'sur %s, la section Pilotage est active et son panneau liste Activite, les salles puis chaque jeu actif',
    async (depart) => {
      await monter(depart, avecRoles('MEMBER', 'COORDINATEUR'))

      expect(
        await within(rail()).findByRole('link', { name: 'Pilotage' }),
      ).toHaveAttribute('aria-current', 'page')
      const sommaire = within(panneau()).getByRole('navigation', {
        name: 'Pilotage',
      })
      await waitFor(() => {
        expect(
          within(sommaire)
            .getAllByRole('link')
            .map((lien) => lien.getAttribute('href')),
        ).toEqual([
          '/e/e1/s/s1/activite',
          '/e/e1/s/s1/occupation-salles',
          '/e/e1/s/s1/indicateurs/ars',
          '/e/e1/s/s1/indicateurs/q',
        ])
      })
      expect(within(sommaire).getByText("Jeux d'indicateurs")).toBeVisible()
      expect(within(panneau()).getByText('Période')).toBeVisible()
    },
  )

  it('rouvre le dernier jeu visite', async () => {
    const premier = await monter(
      '/e/e1/s/s1/indicateurs/q',
      avecRoles('MEMBER', 'COORDINATEUR'),
    )
    await within(rail()).findByRole('link', { name: 'Pilotage' })
    premier.unmount()

    await monter('/e/e1/s/s1/dashboard', avecRoles('MEMBER', 'COORDINATEUR'))

    await waitFor(() => {
      expect(
        within(rail()).getByRole('link', { name: 'Pilotage' }),
      ).toHaveAttribute('href', '/e/e1/s/s1/indicateurs/q')
    })
  })

  // Sans `stats:read`, les jeux ne sont meme pas demandes.
  it('mene la lecture a l Activite', async () => {
    await monter('/e/e1/s/s1/dashboard', avecRoles('MEMBER', 'LECTURE'))

    expect(
      await within(rail()).findByRole('link', { name: 'Pilotage' }),
    ).toHaveAttribute('href', '/e/e1/s/s1/activite')
    expect(lecturesDesJeux()).toEqual([])
  })
})

describe('section Reglages', () => {
  it('ouvre Planning la premiere fois, puis la derniere page visitee', async () => {
    const premier = await monter(
      '/e/e1/s/s1/dashboard',
      avecRoles('MEMBER', 'COORDINATEUR'),
    )
    expect(
      await within(rail()).findByRole('link', { name: 'Réglages' }),
    ).toHaveAttribute('href', '/e/e1/s/s1/planning')
    premier.unmount()

    await monter('/e/e1/s/s1/thematic', avecRoles('MEMBER', 'COORDINATEUR'))
    await waitFor(() => {
      expect(
        within(rail()).getByRole('link', { name: 'Réglages' }),
      ).toHaveAttribute('href', '/e/e1/s/s1/thematic')
    })
  })

  it('range le sommaire du panneau par famille, avec la page ouverte en surbrillance', async () => {
    await monter('/e/e1/s/s1/thematic', avecRoles('MEMBER', 'COORDINATEUR'))

    const sommaire = await within(panneau()).findByRole('navigation', {
      name: 'Réglages',
    })
    expect(within(sommaire).getByText('Organisation')).toBeVisible()
    expect(within(sommaire).getByText('Équipe')).toBeVisible()
    expect(
      within(sommaire).getByRole('link', { current: 'page' }),
    ).toHaveTextContent('ThématiquesAteliers et soignants habilités')
    // Ni repere au-dessus du contenu, ni actions rapides dans les Reglages.
    expect(screen.queryByText('Réglages › Organisation')).toBeNull()
    expect(within(panneau()).queryByText('Nouveau rendez-vous')).toBeNull()
  })

  it('ouvre au survol un menu des pages, rangees par famille', async () => {
    await monter('/e/e1/s/s1/dashboard', avecRoles('MEMBER', 'COORDINATEUR'))

    await userEvent.hover(
      await within(rail()).findByRole('link', { name: 'Réglages' }),
    )
    const menu = await screen.findByRole('dialog')
    expect(
      within(menu)
        .getAllByRole('link')
        .map((lien) => lien.textContent),
    ).toEqual([
      'Planning',
      'Thématiques',
      'Soignants',
      'Salles',
      'Fiche patient',
      'Diagnostics éducatifs',
      'Document patient',
      'Indicateurs',
      'Modèles',
      'Correspondants',
      'Réglages de l’espace',
      'Compétences',
      'Membres',
      "Journal d'activité",
      'Infos du service',
      // Tache temporaire, apres les familles (la fonctionnalite repond ici).
      "RDV de l'ancienne app",
    ])
  })
})

describe('badge du service', () => {
  const deuxServices: User = {
    ...utilisateur,
    establishments: [
      {
        ...(utilisateur.establishments[0] as User['establishments'][number]),
        services: [
          { id: 's1', name: 'Cardiologie', ...svcRole('COORDINATEUR') },
          { id: 's2', name: 'Pneumologie', ...svcRole('COORDINATEUR') },
        ],
      },
    ],
  }

  it('change de service en restant sur la meme section', async () => {
    const { router } = await monter('/e/e1/s/s1/activite', deuxServices)

    await userEvent.click(
      await within(rail()).findByRole('button', {
        name: 'Changer de service (actuellement : Cardiologie)',
      }),
    )
    expect(
      screen.getByRole('link', { name: "Administration de l'établissement" }),
    ).toHaveAttribute('href', '/e/e1/admin')
    await userEvent.click(screen.getByRole('button', { name: /Pneumologie/ }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/e/e1/s/s2/activite')
    })
  })

  it('n ouvre aucun menu pour un seul service et rien a administrer', async () => {
    await monter('/e/e1/s/s1/dashboard', avecRoles('MEMBER', 'COORDINATEUR'))

    await waitFor(() => {
      expect(within(rail()).getByText('Cardio')).toBeInTheDocument()
    })
    expect(
      screen.queryByRole('button', { name: /Changer de service/ }),
    ).not.toBeInTheDocument()
  })

  it.each([
    ['Cardiologie', 'CA'],
    ['Soins de suite', 'SS'],
    ['ORL', 'OR'],
  ])('donne a %s les initiales %s', (nom, attendu) => {
    expect(initiales(nom)).toBe(attendu)
  })
})

describe('logo et compte', () => {
  it('mene a l agenda du service courant', async () => {
    await monter('/e/e1/s/s1/dashboard')

    await waitFor(() => {
      expect(screen.getByTitle('Agenda')).toHaveAttribute(
        'href',
        '/e/e1/s/s1/agenda',
      )
    })
  })

  it('n est pas un lien pour un compte sans aucun service', async () => {
    await monter('/e/e1/admin/members', avecRoles('ADMIN', null))

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
        'etepea',
      )
    })
    expect(screen.queryByTitle('Agenda')).not.toBeInTheDocument()
  })

  it('porte Parametres et Deconnecter dans le menu du compte', async () => {
    await monter('/e/e1/s/s1/dashboard')

    await userEvent.click(
      await within(rail()).findByRole('button', { name: 'Menu du compte' }),
    )
    expect(screen.getByText('Paramètres')).toBeInTheDocument()
    expect(screen.getByText('Déconnecter')).toBeInTheDocument()
  })
})
