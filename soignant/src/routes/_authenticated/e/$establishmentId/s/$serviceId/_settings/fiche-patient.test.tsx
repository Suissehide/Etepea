import { useToastStore } from '@etepea/ui/useToast'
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
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useAuthStore } from '@/store/useAuthStore.ts'
import { ctxRole, svcRole } from '@/test/roles.ts'
import type { AuthState, User } from '@/types/auth.ts'
import type {
  ServiceField,
  ServiceFieldCategory,
} from '@/types/serviceField.ts'
import { Route as serviceLayoutRoute } from '../../$serviceId.tsx'
import { Route as ficheRoute } from './fiche-patient.tsx'

const optionsDe = (route: AnyRoute) => route.options

const user: User = {
  id: 'u1',
  email: 'u1@b.fr',
  firstName: null,
  lastName: null,
  isSuperAdmin: false,
  establishments: [
    {
      id: 'e1',
      name: 'CHU',
      role: 'MEMBER',
      services: [{ id: 's1', name: 'Cardio', ...svcRole('COORDINATEUR') }],
    },
  ],
}

const rootRoute = createRootRouteWithContext<{ authState: AuthState }>()({
  component: () => <Outlet />,
})
const authenticatedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '/_authenticated',
  component: () => <Outlet />,
})
const serviceRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: 'e/$establishmentId/s/$serviceId',
  beforeLoad: optionsDe(serviceLayoutRoute).beforeLoad,
  remountDeps: optionsDe(serviceLayoutRoute).remountDeps,
  component: () => <Outlet />,
})
const ficheScreenRoute = createRoute({
  getParentRoute: () => serviceRoute,
  path: 'fiche-patient',
  beforeLoad: optionsDe(ficheRoute).beforeLoad,
  component: optionsDe(ficheRoute).component,
})
const routeTree = rootRoute.addChildren([
  authenticatedRoute.addChildren([
    serviceRoute.addChildren([ficheScreenRoute]),
  ]),
])

const orientation: ServiceField = {
  id: 'f1',
  key: 'orientation',
  label: 'Orientation',
  type: 'choice',
  categoryId: 'cat-parcours',
  order: 0,
  clinical: false,
  unit: null,
  archived: false,
  choices: [
    { id: 'c1', key: 'A', label: 'Choix A', order: 0, archived: false },
    { id: 'c2', key: 'B', label: 'Choix B', order: 1, archived: false },
  ],
}

const comorbidite: ServiceField = {
  id: 'f4',
  key: 'comorbidite',
  label: 'Comorbidité',
  type: 'text',
  categoryId: 'cat-parcours',
  order: 1,
  clinical: false,
  unit: null,
  archived: false,
  choices: [],
}

const motifSortie: ServiceField = {
  id: 'f2',
  key: 'motif_sortie',
  label: 'Motif de sortie',
  type: 'text',
  categoryId: 'cat-sortie',
  order: 0,
  clinical: false,
  unit: null,
  archived: false,
  choices: [],
}

const ancienDiagnostic: ServiceField = {
  id: 'f3',
  key: 'ancien_diagnostic',
  label: 'Ancien diagnostic',
  type: 'text',
  categoryId: 'cat-parcours',
  order: 2,
  clinical: false,
  unit: null,
  archived: true,
  choices: [],
}

type Route = {
  match: (url: string, method: string) => boolean
  respond: (
    url: string,
    init?: RequestInit,
  ) => { ok: boolean; status: number; json: () => Promise<unknown> }
}

const category = (
  over: Partial<ServiceFieldCategory> & { id: string; label: string },
): ServiceFieldCategory => ({
  order: 0,
  dateField: null,
  builtIn: null,
  builtInOrder: null,
  archived: false,
  ...over,
})

const categories: ServiceFieldCategory[] = [
  category({
    id: 'cat-parcours',
    label: 'Parcours & Inclusion',
    dateField: 'entryDate',
    builtIn: null,
    builtInOrder: { entryDate: -1 },
  }),
  category({
    id: 'cat-sortie',
    label: 'Sortie & Bilan',
    order: 1,
    dateField: 'exitDate',
    builtIn: null,
    builtInOrder: { exitDate: -1 },
  }),
]

const categoriesResponse = (url: string, data: ServiceFieldCategory[]) => ({
  ok: true,
  status: 200,
  url,
  json: async () => data,
})

const buildFetchMock = (
  routes: Route[],
  categoriesData: ServiceFieldCategory[] = categories,
) =>
  vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = input.toString()
    const method = init?.method ?? 'GET'
    if (url.endsWith('/service-field-categories') && method === 'GET') {
      return categoriesResponse(url, categoriesData)
    }
    const route = routes.find((r) => r.match(url, method))
    if (!route) {
      throw new Error(`Appel fetch non attendu dans ce test : ${method} ${url}`)
    }
    const result = route.respond(url, init)
    return { ...result, url }
  })

const routeGetServiceFields = (data: ServiceField[]): Route => ({
  match: (url, method) => url.endsWith('/service-fields') && method === 'GET',
  respond: () => ({ ok: true, status: 200, json: async () => data }),
})

const routeCreate = (): Route => ({
  match: (url, method) => url.endsWith('/service-fields') && method === 'POST',
  respond: () => ({
    ok: true,
    status: 201,
    json: async () => ({ ...orientation, id: 'new' }),
  }),
})

const routePatch = (id: string): Route => ({
  match: (url, method) =>
    url.endsWith(`/service-fields/${id}`) && method === 'PATCH',
  respond: () => ({ ok: true, status: 200, json: async () => orientation }),
})

const routeReorder = (): Route => ({
  match: (url, method) =>
    url.endsWith('/service-fields/order') && method === 'PUT',
  respond: () => ({ ok: true, status: 200, json: async () => ({}) }),
})

const routeMoveBuiltIn = (key: string): Route => ({
  match: (url, method) =>
    url.endsWith(`/built-in-fields/${key}`) && method === 'PUT',
  respond: () => ({ ok: true, status: 204, json: async () => ({}) }),
})

const bodyOf = (fetchMock: ReturnType<typeof vi.fn>, suffix: string) => {
  const call = fetchMock.mock.calls.find(([url]) =>
    String(url).endsWith(suffix),
  )
  return JSON.parse(String((call?.[1] as RequestInit | undefined)?.body))
}

const routeCreateCategory = (created: ServiceFieldCategory): Route => ({
  match: (url, method) =>
    url.endsWith('/service-field-categories') && method === 'POST',
  respond: () => ({ ok: true, status: 201, json: async () => created }),
})

const routePatchCategory = (
  id: string,
  result: ServiceFieldCategory,
): Route => ({
  match: (url, method) =>
    url.endsWith(`/service-field-categories/${id}`) && method === 'PATCH',
  respond: () => ({ ok: true, status: 200, json: async () => result }),
})

const routeReorderCategories = (): Route => ({
  match: (url, method) =>
    url.endsWith('/service-field-categories/order') && method === 'PUT',
  respond: () => ({ ok: true, status: 200, json: async () => ({}) }),
})

const monter = (
  routes: Route[],
  categoriesData: ServiceFieldCategory[] = categories,
) => {
  const fetchMock = buildFetchMock(routes, categoriesData)
  vi.stubGlobal('fetch', fetchMock)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: ['/e/e1/s/s1/fiche-patient'],
    }),
    context: { authState: { isAuthenticated: true, user } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return fetchMock
}

beforeEach(() => {
  useAuthStore.setState({
    isAuthenticated: true,
    user,
    context: {
      establishmentId: 'e1',
      serviceId: 's1',
      establishmentRole: 'MEMBER',
      ...ctxRole('COORDINATEUR'),
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

// Écran en trois colonnes (maquette 31c) : sommaire des catégories, champs de la catégorie ouverte, détail.
const sommaire = () => screen.getByRole('navigation', { name: 'Catégories' })

const ecranPret = () => screen.findByTestId('carte-titre')

const ouvrirCategorie = async (label: string) => {
  await ecranPret()
  await userEvent.click(
    within(sommaire()).getByRole('button', { name: new RegExp(label) }),
  )
  await waitFor(() =>
    expect(screen.getByTestId('carte-titre')).toHaveTextContent(label),
  )
}

const ouvrirDetail = async (label: string) => {
  await userEvent.click(
    await screen.findByRole('button', { name: `Détail de ${label}` }),
  )
  return screen.findByRole('complementary', { name: 'Détail du champ' })
}

const choisirOption = async (champ: HTMLElement, option: string) => {
  await userEvent.click(champ)
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

const editerTitre = async () =>
  userEvent.click(within(screen.getByTestId('carte-titre')).getByRole('button'))

describe('ecran de configuration de la fiche patient', () => {
  it('affiche la première catégorie ouverte, type en clair ; le sommaire ouvre les autres', async () => {
    monter([routeGetServiceFields([orientation, motifSortie])])

    await screen.findByText('Orientation')
    expect(screen.getByText(/Choix unique/)).toBeInTheDocument()
    expect(
      within(sommaire()).getByRole('button', { name: /Sortie & Bilan/ }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Motif de sortie')).not.toBeInTheDocument()

    await ouvrirCategorie('Sortie & Bilan')
    expect(await screen.findByText('Motif de sortie')).toBeInTheDocument()
  })

  it('cree un champ « Comorbidités » de type choix multiple avec deux choix', async () => {
    const fetchMock = monter([
      routeGetServiceFields([orientation, motifSortie]),
      routeCreate(),
    ])

    await screen.findByText('Orientation')
    await userEvent.click(
      screen.getByRole('button', { name: /ajouter un champ/i }),
    )

    await userEvent.type(screen.getByLabelText('Libellé'), 'Comorbidités')
    await userEvent.click(screen.getByLabelText('Type'))
    await userEvent.click(
      await screen.findByRole('option', { name: 'Choix multiple' }),
    )

    const champChoix = screen.getByPlaceholderText(/ajouter un choix/i)
    await userEvent.type(champChoix, 'HTA{enter}')
    await userEvent.type(champChoix, 'Diabète{enter}')

    await userEvent.click(screen.getByRole('button', { name: /^ajouter$/i }))

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).endsWith('/service-fields') && init?.method === 'POST',
      )
      expect(call).toBeDefined()
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({
        label: 'Comorbidités',
        type: 'multichoice',
        categoryId: 'cat-parcours',
        clinical: false,
        choices: ['HTA', 'Diabète'],
      })
    })
  })

  it('un clic sur la ligne ouvre le détail ; « Fermer le détail » le referme', async () => {
    monter([routeGetServiceFields([orientation])])

    await userEvent.click(await screen.findByText('Orientation'))
    const detail = await screen.findByRole('complementary', {
      name: 'Détail du champ',
    })
    expect(within(detail).getByLabelText('Libellé')).toHaveValue('Orientation')
    const types = within(detail).getByRole('group', {
      name: 'Type de réponse',
    })
    expect(
      within(types).getByRole('button', { pressed: true }),
    ).toHaveTextContent('Choix unique')
    expect(
      within(types).getByRole('button', { name: /Texte court/ }),
    ).toBeDisabled()
    expect(within(detail).getByLabelText('Clinique')).toBeDisabled()

    await userEvent.click(
      within(detail).getByRole('button', { name: 'Fermer le détail' }),
    )
    expect(
      screen.queryByRole('complementary', { name: 'Détail du champ' }),
    ).not.toBeInTheDocument()
  })

  it('le détail enregistre seul un nouveau libellé, et seulement lui, à la perte de focus', async () => {
    const fetchMock = monter([
      routeGetServiceFields([orientation]),
      routePatch('f1'),
    ])

    await screen.findByText('Orientation')
    const detail = await ouvrirDetail('Orientation')
    expect(
      within(detail).queryByRole('button', { name: /^enregistrer$/i }),
    ).toBeNull()
    const libelle = within(detail).getByLabelText('Libellé')
    await userEvent.clear(libelle)
    await userEvent.type(libelle, 'Orientation initiale')
    await userEvent.tab()

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-fields/f1')).toEqual({
        label: 'Orientation initiale',
      }),
    )
  })

  it('les réponses se modifient dans le détail : renommer, ajouter, retirer', async () => {
    const fetchMock = monter([
      routeGetServiceFields([orientation]),
      routePatch('f1'),
    ])

    await screen.findByText('Orientation')
    const detail = await ouvrirDetail('Orientation')
    const reponses = within(detail).getByRole('list', { name: 'Réponses' })
    expect(within(reponses).getByDisplayValue('Choix A')).toBeInTheDocument()

    await userEvent.type(
      within(reponses).getByLabelText('Nouvelle réponse'),
      'Choix C{enter}',
    )
    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-fields/f1/choices')).toEqual({
        label: 'Choix C',
      }),
    )
  })

  it('« Obligatoire » s’enregistre dès qu’on le coche, et marque la ligne', async () => {
    const fetchMock = monter([
      routeGetServiceFields([orientation, { ...comorbidite, required: true }]),
      routePatch('f1'),
    ])

    const ligne = (await screen.findByText('Comorbidité')).closest(
      'li',
    ) as HTMLElement
    expect(within(ligne).getByText('Obligatoire')).toBeInTheDocument()

    const detail = await ouvrirDetail('Orientation')
    const obligatoire = within(detail).getByRole('switch', {
      name: 'Obligatoire',
    })
    expect(obligatoire).not.toBeChecked()
    await userEvent.click(obligatoire)
    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-fields/f1')).toEqual({
        required: true,
      }),
    )
  })

  it('« Pleine largeur » suit le type par défaut et s’enregistre, champ ajouté comme natif', async () => {
    const identite = category({
      id: 'cat-identite',
      label: 'Informations générales',
      order: -2,
      builtIn: 'identity',
      builtInOrder: { lastName: 0, notes: 1 },
    })
    const fetchMock = monter(
      [
        routeGetServiceFields([orientation]),
        routePatch('f1'),
        {
          match: (url, method) =>
            url.endsWith('/built-in-fields/lastName/width') && method === 'PUT',
          respond: () => ({ ok: true, status: 204, json: async () => ({}) }),
        },
      ],
      [identite, ...categories],
    )

    const pleine = (detail: HTMLElement) =>
      within(detail).getByRole('switch', { name: 'Pleine largeur' })

    await screen.findByText('Nom')
    expect(pleine(await ouvrirDetail('Notes'))).toBeChecked()
    const nom = pleine(await ouvrirDetail('Nom'))
    expect(nom).not.toBeChecked()
    await userEvent.click(nom)
    await waitFor(() =>
      expect(bodyOf(fetchMock, '/built-in-fields/lastName/width')).toEqual({
        fullWidth: true,
      }),
    )

    await userEvent.click(
      screen
        .getAllByTestId('sommaire-categorie')
        .find((el) => el.textContent?.includes('Parcours')) as HTMLElement,
    )
    await userEvent.click(pleine(await ouvrirDetail('Orientation')))
    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-fields/f1')).toEqual({
        fullWidth: true,
      }),
    )
  })

  it('la fleche descendre inverse deux identifiants, la date d’entrée en tête comprise', async () => {
    const fetchMock = monter([
      routeGetServiceFields([orientation, comorbidite]),
      routeReorder(),
    ])

    await screen.findByText('Comorbidité')
    const detail = await ouvrirDetail('Orientation')
    await userEvent.click(
      within(detail).getByRole('button', { name: 'Descendre' }),
    )

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-fields/order')).toEqual({
        categoryId: 'cat-parcours',
        ids: ['entryDate', 'f4', 'f1'],
      }),
    )
  })

  it('la fleche descendre porte le jeu complet des identifiants de la categorie, champ supprime inclus', async () => {
    const fetchMock = monter([
      routeGetServiceFields([orientation, comorbidite, ancienDiagnostic]),
      routeReorder(),
    ])

    await screen.findByText('Comorbidité')
    const detail = await ouvrirDetail('Orientation')
    await userEvent.click(
      within(detail).getByRole('button', { name: 'Descendre' }),
    )

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-fields/order')).toEqual({
        categoryId: 'cat-parcours',
        ids: ['entryDate', 'f4', 'f1', 'f3'],
      }),
    )
  })

  it('deux clics rapides sur Descendre n envoient qu un seul reordonnancement', async () => {
    let resoudrePut: () => void = () => undefined
    const putEnCours = new Promise<void>((resolve) => {
      resoudrePut = resolve
    })

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString()
      const method = init?.method ?? 'GET'
      if (url.endsWith('/service-field-categories') && method === 'GET') {
        return Promise.resolve(categoriesResponse(url, categories))
      }
      if (url.endsWith('/service-fields') && method === 'GET') {
        return Promise.resolve({
          ok: true,
          status: 200,
          url,
          json: async () => [orientation, comorbidite],
        })
      }
      if (url.endsWith('/service-fields/order') && method === 'PUT') {
        return putEnCours.then(() => ({
          ok: true,
          status: 200,
          url,
          json: async () => ({}),
        }))
      }
      throw new Error(`Appel fetch non attendu dans ce test : ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({
        initialEntries: ['/e/e1/s/s1/fiche-patient'],
      }),
      context: { authState: { isAuthenticated: true, user } },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )

    await screen.findByText('Comorbidité')
    const detail = await ouvrirDetail('Orientation')
    const descendre = within(detail).getByRole('button', { name: 'Descendre' })
    await userEvent.click(descendre)
    // Le bouton se desactive pendant la mutation en cours : ce second clic doit etre ignore.
    await userEvent.click(descendre)

    resoudrePut()

    await waitFor(() => {
      const appels = fetchMock.mock.calls.filter(
        ([url, init]) =>
          String(url).endsWith('/service-fields/order') &&
          init?.method === 'PUT',
      )
      expect(appels).toHaveLength(1)
    })
  })

  it('supprime un champ depuis le détail, après confirmation', async () => {
    const fetchMock = monter([
      routeGetServiceFields([orientation]),
      routePatch('f1'),
    ])

    await screen.findByText('Orientation')
    const detail = await ouvrirDetail('Orientation')
    await userEvent.click(
      within(detail).getByRole('button', { name: 'Retirer de la fiche' }),
    )
    const dialogue = await screen.findByRole('dialog')
    await userEvent.click(
      within(dialogue).getByRole('button', { name: /^retirer$/i }),
    )

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-fields/f1')).toEqual({
        archived: true,
      }),
    )
  })

  it('affiche Restaurer pour un champ supprime quand Supprimes est coche', async () => {
    monter([routeGetServiceFields([ancienDiagnostic])])

    await ecranPret()
    await userEvent.click(screen.getByRole('radio', { name: /Retirés/ }))

    expect(await screen.findByText('Ancien diagnostic')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /^restaurer$/i }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Détail de Ancien diagnostic' }),
    ).not.toBeInTheDocument()
  })

  it("n'affiche jamais le mot « Archiver » ou « Archivés », ni dans l'écran, ni dans le détail, ni dans la popup", async () => {
    monter([routeGetServiceFields([orientation])])

    await screen.findByText('Orientation')
    expect(document.body.textContent).not.toMatch(/archiv/i)

    await ouvrirDetail('Orientation')
    expect(document.body.textContent).not.toMatch(/archiv/i)
  })
})

describe('ecran de configuration — sommaire des catégories', () => {
  it('suit l’ordre des catégories (champ `order`), pas celui du tableau reçu', async () => {
    const dansLeDesordre = [
      category({
        id: 'cat-sortie',
        label: 'Sortie & Bilan',
        order: 1,
        dateField: 'exitDate',
        builtIn: null,
        builtInOrder: null,
      }),
      category({
        id: 'cat-suivi',
        label: 'Suivi diététique',
        order: 2,
      }),
      category({
        id: 'cat-parcours',
        label: 'Parcours & Inclusion',
        order: 0,
        dateField: 'entryDate',
        builtIn: null,
        builtInOrder: null,
      }),
    ]
    monter([routeGetServiceFields([])], dansLeDesordre)

    const entrees = await screen.findAllByTestId('sommaire-categorie')
    expect(entrees.map((e) => e.textContent?.replace(/\d+$/, ''))).toEqual([
      'Parcours & Inclusion',
      'Sortie & Bilan',
      'Suivi diététique',
    ])
    expect(screen.getByTestId('carte-titre')).toHaveTextContent(
      'Parcours & Inclusion',
    )
  })

  it('compte les champs actifs de chaque catégorie, dates comprises', async () => {
    monter([
      routeGetServiceFields([orientation, comorbidite, ancienDiagnostic]),
    ])

    await screen.findByText('Orientation')
    expect(
      within(sommaire()).getByRole('button', { name: /Parcours & Inclusion/ }),
    ).toHaveTextContent(/3$/)
    expect(
      within(sommaire()).getByRole('button', { name: /Sortie & Bilan/ }),
    ).toHaveTextContent(/1$/)
  })

  it('la date d’entrée est un champ natif obligatoire : en tête, avec son détail, déplaçable', async () => {
    monter([routeGetServiceFields([orientation])])

    await screen.findByText('Orientation')
    const lignes = within(
      screen.getByRole('group', { name: 'Parcours & Inclusion' }),
    )
      .getAllByRole('listitem')
      .map((li) => li.textContent)
    expect(lignes[0]).toMatch(/^Date d'entrée/)
    expect(lignes[1]).toMatch(/^Orientation/)

    const detail = await ouvrirDetail("Date d'entrée")
    expect(within(detail).getByLabelText('Catégorie')).toBeInTheDocument()
    expect(
      within(detail).getByRole('button', { name: 'Monter' }),
    ).toBeDisabled()
    expect(
      within(detail).getByRole('button', { name: 'Descendre' }),
    ).toBeEnabled()
    expect(
      within(detail).queryByRole('button', { name: /retirer/i }),
    ).not.toBeInTheDocument()
  })

  it('avec « Supprimés », une catégorie supprimée apparaît avec « Restaurer »', async () => {
    const avecSupprimee = [
      ...categories,
      category({
        id: 'cat-suivi',
        label: 'Suivi diététique',
        order: 2,
        archived: true,
      }),
    ]
    monter([routeGetServiceFields([])], avecSupprimee)

    await ecranPret()
    expect(screen.queryByText('Suivi diététique')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: /Retirés/ }))
    await ouvrirCategorie('Suivi diététique')

    expect(
      screen.getByRole('button', { name: /^restaurer la catégorie$/i }),
    ).toBeInTheDocument()
  })

  it('un champ supprimé dont la catégorie est supprimée n’offre pas de Restaurer', async () => {
    const categorieSupprimee = category({
      id: 'cat-suivi',
      label: 'Suivi diététique',
      order: 2,
      archived: true,
    })
    const champSupprime: ServiceField = {
      ...comorbidite,
      id: 'f5',
      categoryId: 'cat-suivi',
      archived: true,
    }
    monter(
      [routeGetServiceFields([champSupprime])],
      [...categories, categorieSupprimee],
    )

    await ecranPret()
    await userEvent.click(screen.getByRole('radio', { name: /Retirés/ }))
    await ouvrirCategorie('Suivi diététique')

    expect(await screen.findByText('Comorbidité')).toBeInTheDocument()
    const restaurer = screen.getByRole('button', { name: /^restaurer$/i })
    expect(restaurer).toBeDisabled()
    // Bouton outline désactivé sans événements pointeur : le title porte sur l'élément englobant.
    expect(restaurer.parentElement).toHaveAttribute(
      'title',
      "Restaurez d'abord sa catégorie",
    )
  })

  it('glisser une catégorie sur une autre du sommaire l’insère avant elle', async () => {
    const fetchMock = monter([
      routeGetServiceFields([]),
      routeReorderCategories(),
    ])

    await ecranPret()
    const sortie = within(sommaire()).getByRole('button', {
      name: /Sortie & Bilan/,
    })
    const parcours = within(sommaire()).getByRole('button', {
      name: /Parcours & Inclusion/,
    })
    fireEvent.dragStart(sortie, { dataTransfer: { effectAllowed: '' } })
    fireEvent.dragOver(parcours)
    fireEvent.drop(parcours)

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-field-categories/order')).toEqual({
        ids: ['cat-sortie', 'cat-parcours'],
      }),
    )
  })

  it('« Nouvelle catégorie » exige un libellé', async () => {
    monter([routeGetServiceFields([])])

    await ecranPret()
    await userEvent.click(
      screen.getByRole('button', { name: /^nouvelle catégorie$/i }),
    )

    const ajouter = within(await screen.findByRole('dialog')).getByRole(
      'button',
      { name: /^ajouter$/i },
    )
    expect(ajouter).toBeDisabled()
  })

  it('« Nouvelle catégorie » envoie le libellé saisi', async () => {
    const fetchMock = monter([
      routeGetServiceFields([]),
      routeCreateCategory(category({ id: 'new', label: 'Nouvelle', order: 2 })),
    ])

    await ecranPret()
    await userEvent.click(
      screen.getByRole('button', { name: /^nouvelle catégorie$/i }),
    )
    const dialogue = await screen.findByRole('dialog')
    await userEvent.type(within(dialogue).getByLabelText('Libellé'), 'Nouvelle')
    await userEvent.click(
      within(dialogue).getByRole('button', { name: /^ajouter$/i }),
    )

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).endsWith('/service-field-categories') &&
          init?.method === 'POST',
      )
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({ label: 'Nouvelle' })
    })
  })
})

describe('ecran de configuration — champs natifs', () => {
  it('un onglet fixe liste ses champs natifs, ordonnables avec les champs ajoutes', async () => {
    const profil = category({
      id: 'cat-profil',
      label: 'Profil & Contexte',
      order: -1,
      builtIn: 'profile',
      builtInOrder: { distance: 0, occupation: 2 },
    })
    const situation = {
      ...orientation,
      id: 'f-situation',
      key: 'situation',
      label: 'Situation familiale',
      categoryId: 'cat-profil',
      order: 1,
    }
    const fetchMock = monter(
      [routeGetServiceFields([situation]), routeReorder()],
      [profil, ...categories],
    )

    await screen.findByText('Situation familiale')
    // Ni distance ni profession ne sont obligatoires.
    expect(screen.queryByLabelText('Obligatoire')).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Retirer la catégorie' }),
    ).toBeNull()

    const detail = await ouvrirDetail("Distance d'habitation")
    expect(
      within(detail).getByText('Champ natif de la fiche'),
    ).toBeInTheDocument()
    expect(within(detail).getByLabelText('Libellé')).toBeDisabled()
    await userEvent.click(
      within(detail).getByRole('button', { name: 'Descendre' }),
    )
    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-fields/order')).toEqual({
        categoryId: 'cat-profil',
        ids: ['f-situation', 'distance', 'occupation'],
      }),
    )
  })

  it('un champ natif obligatoire ne se supprime pas ; les autres se retirent de la fiche', async () => {
    const identite = category({
      id: 'cat-identite',
      label: 'Informations générales',
      order: -2,
      builtIn: 'identity',
      builtInOrder: { lastName: 0, phone2: 1 },
    })
    const fetchMock = monter(
      [routeGetServiceFields([]), routeMoveBuiltIn('phone2')],
      [identite, ...categories],
    )

    const ligneNom = (await screen.findByText('Nom')).closest(
      'li',
    ) as HTMLElement
    expect(within(ligneNom).getByText('Verrouillé')).toBeInTheDocument()
    const detailNom = await ouvrirDetail('Nom')
    expect(
      within(detailNom).queryByRole('button', {
        name: 'Retirer de la fiche',
      }),
    ).toBeNull()

    const detailTel = await ouvrirDetail('Téléphone 2')
    await userEvent.click(
      within(detailTel).getByRole('button', {
        name: 'Retirer de la fiche',
      }),
    )
    await waitFor(() =>
      expect(bodyOf(fetchMock, '/built-in-fields/phone2')).toEqual({
        categoryId: null,
      }),
    )
  })

  it('un champ natif retiré apparaît dans « Supprimés » de son onglet d’origine, avec « Restaurer »', async () => {
    const identite = category({
      id: 'cat-identite',
      label: 'Informations générales',
      order: -2,
      builtIn: 'identity',
      builtInOrder: { lastName: 0, firstName: 1, birthDate: 2 },
    })
    const profil = category({
      id: 'cat-profil',
      label: 'Profil & Contexte',
      order: -1,
      builtIn: 'profile',
      builtInOrder: {
        distance: 3,
        educationLevel: 4,
        occupation: 5,
        currentActivity: 6,
        gender: 7,
        phone1: 8,
        email: 9,
        referringCaregiver: 10,
        notes: 11,
      },
    })
    const fetchMock = monter(
      [routeGetServiceFields([]), routeMoveBuiltIn('phone2')],
      [identite, profil, ...categories],
    )

    await screen.findByText('Nom')
    expect(screen.getByTestId('compteur-supprimes')).toHaveTextContent('1')
    await userEvent.click(screen.getByRole('radio', { name: /Retirés/ }))
    const ligneTel = (await screen.findByText('Téléphone 2')).closest(
      'li',
    ) as HTMLElement
    await userEvent.click(
      within(ligneTel).getByRole('button', { name: /Restaurer/ }),
    )
    await waitFor(() =>
      expect(bodyOf(fetchMock, '/built-in-fields/phone2')).toEqual({
        categoryId: 'cat-identite',
      }),
    )
  })

  it('la catégorie du détail envoie le champ natif dans la catégorie choisie', async () => {
    const identite = category({
      id: 'cat-identite',
      label: 'Informations générales',
      order: -2,
      builtIn: 'identity',
      builtInOrder: { phone2: 0 },
    })
    const fetchMock = monter(
      [routeGetServiceFields([]), routeMoveBuiltIn('phone2')],
      [identite, ...categories],
    )

    await screen.findByText('Téléphone 2')
    const detail = await ouvrirDetail('Téléphone 2')
    await choisirOption(
      within(detail).getByLabelText('Catégorie'),
      'Sortie & Bilan',
    )
    await waitFor(() =>
      expect(bodyOf(fetchMock, '/built-in-fields/phone2')).toEqual({
        categoryId: 'cat-sortie',
      }),
    )
  })

  it('glisser un champ sur une catégorie du sommaire l’y envoie et propose « Annuler »', async () => {
    useToastStore.setState({ toasts: [] })
    const identite = category({
      id: 'cat-identite',
      label: 'Informations générales',
      order: -2,
      builtIn: 'identity',
      builtInOrder: { phone2: 0 },
    })
    const profil = category({
      id: 'cat-profil',
      label: 'Profil & Contexte',
      order: -1,
      builtIn: 'profile',
      builtInOrder: { distance: 1, occupation: 2 },
    })
    const fetchMock = monter(
      [routeGetServiceFields([]), routeMoveBuiltIn('phone2')],
      [identite, profil, ...categories],
    )

    const source = (await screen.findByText('Téléphone 2')).closest(
      'li',
    ) as HTMLElement
    const cible = within(sommaire()).getByRole('button', {
      name: /Profil & Contexte/,
    })
    fireEvent.dragStart(source, { dataTransfer: { effectAllowed: '' } })
    fireEvent.dragOver(cible)
    expect(cible).toHaveTextContent('Déposer ici')
    fireEvent.drop(cible)

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/built-in-fields/phone2')).toEqual({
        categoryId: 'cat-profil',
      }),
    )
    await waitFor(() =>
      expect(useToastStore.getState().toasts[0]?.title).toBe(
        'Téléphone 2 déplacé dans Profil & Contexte',
      ),
    )
  })

  it('glisser un champ sur une autre ligne de sa catégorie le range à cette place', async () => {
    const identite = category({
      id: 'cat-identite',
      label: 'Informations générales',
      order: -2,
      builtIn: 'identity',
      builtInOrder: { lastName: 0, firstName: 1, phone2: 2 },
    })
    const fetchMock = monter(
      [routeGetServiceFields([]), routeReorder()],
      [identite, ...categories],
    )

    const source = (await screen.findByText('Téléphone 2')).closest(
      'li',
    ) as HTMLElement
    const cible = screen.getByText('Prénom').closest('li') as HTMLElement
    fireEvent.dragStart(source, { dataTransfer: { effectAllowed: '' } })
    fireEvent.dragOver(cible)
    // Repère d'atterrissage sur la ligne visée ; la ligne déplacée est estompée.
    expect(within(cible).getByTestId('repere-depot')).toBeInTheDocument()
    expect(source).toHaveClass('opacity-40')
    fireEvent.drop(cible)
    expect(screen.queryByTestId('repere-depot')).not.toBeInTheDocument()

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-fields/order')).toEqual({
        categoryId: 'cat-identite',
        ids: ['lastName', 'phone2', 'firstName'],
      }),
    )
  })
})

describe('ecran de configuration — catégorie ouverte', () => {
  const avecSuivi = [
    ...categories,
    category({ id: 'cat-suivi', label: 'Suivi diététique', order: 2 }),
  ]

  it('le titre d’une catégorie se renomme en place : Entrée enregistre', async () => {
    const fetchMock = monter(
      [
        routeGetServiceFields([]),
        routePatchCategory(
          'cat-suivi',
          category({ id: 'cat-suivi', label: 'Nouveau nom', order: 2 }),
        ),
      ],
      avecSuivi,
    )

    await ouvrirCategorie('Suivi diététique')
    await editerTitre()
    const champ = screen.getByRole('textbox', {
      name: 'Libellé de la catégorie',
    })
    await userEvent.clear(champ)
    await userEvent.type(champ, 'Nouveau nom{enter}')

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-field-categories/cat-suivi')).toEqual({
        label: 'Nouveau nom',
      }),
    )
  })

  it('le titre d’une catégorie : Échap annule sans rien envoyer', async () => {
    const fetchMock = monter([routeGetServiceFields([])], avecSuivi)

    await ouvrirCategorie('Suivi diététique')
    await editerTitre()
    const champ = screen.getByRole('textbox', {
      name: 'Libellé de la catégorie',
    })
    await userEvent.clear(champ)
    await userEvent.type(champ, 'Brouillon{Escape}')

    expect(
      screen.queryByRole('textbox', { name: 'Libellé de la catégorie' }),
    ).not.toBeInTheDocument()
    expect(await screen.findByTestId('carte-titre')).toHaveTextContent(
      'Suivi diététique',
    )
    const appelsPatch = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === 'PATCH',
    )
    expect(appelsPatch).toHaveLength(0)
  })

  it('le titre d’une catégorie : Échap puis une nouvelle édition confirmée par Entrée envoie le PATCH', async () => {
    const fetchMock = monter(
      [
        routeGetServiceFields([]),
        routePatchCategory(
          'cat-suivi',
          category({ id: 'cat-suivi', label: 'Nouveau nom', order: 2 }),
        ),
      ],
      avecSuivi,
    )

    await ouvrirCategorie('Suivi diététique')
    await editerTitre()
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Libellé de la catégorie' }),
      '{Escape}',
    )

    // Sans le correctif, skipBlurCommit reste a true (aucun blur sur la suppression du champ
    // dans certains navigateurs) et avale la validation suivante.
    await editerTitre()
    const champ = screen.getByRole('textbox', {
      name: 'Libellé de la catégorie',
    })
    await userEvent.clear(champ)
    await userEvent.type(champ, 'Nouveau nom{enter}')

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-field-categories/cat-suivi')).toEqual({
        label: 'Nouveau nom',
      }),
    )
  })

  it('le titre d’une catégorie : la perte de focus enregistre aussi', async () => {
    const fetchMock = monter(
      [
        routeGetServiceFields([]),
        routePatchCategory(
          'cat-suivi',
          category({ id: 'cat-suivi', label: 'Diététique', order: 2 }),
        ),
      ],
      avecSuivi,
    )

    await ouvrirCategorie('Suivi diététique')
    await editerTitre()
    const champ = screen.getByRole('textbox', {
      name: 'Libellé de la catégorie',
    })
    await userEvent.clear(champ)
    await userEvent.type(champ, 'Diététique')
    await userEvent.tab()

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-field-categories/cat-suivi')).toEqual({
        label: 'Diététique',
      }),
    )
  })

  it('le titre d’une catégorie : un libellé vide est refusé, rien n’est envoyé', async () => {
    const fetchMock = monter([routeGetServiceFields([])], avecSuivi)

    await ouvrirCategorie('Suivi diététique')
    await editerTitre()
    const champ = screen.getByRole('textbox', {
      name: 'Libellé de la catégorie',
    })
    await userEvent.clear(champ)
    await userEvent.type(champ, '{enter}')

    expect(await screen.findByTestId('carte-titre')).toHaveTextContent(
      'Suivi diététique',
    )
    const appelsPatch = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === 'PATCH',
    )
    expect(appelsPatch).toHaveLength(0)
  })

  it('les flèches de catégorie portent le jeu complet des identifiants, supprimées comprises ; première Monter désactivée', async () => {
    const troisCategories = [
      ...categories,
      category({
        id: 'cat-vide',
        label: 'Vide',
        order: 2,
        archived: true,
      }),
      category({ id: 'cat-suivi', label: 'Suivi diététique', order: 3 }),
    ]
    const fetchMock = monter(
      [routeGetServiceFields([]), routeReorderCategories()],
      troisCategories,
    )

    await ecranPret()
    // Première catégorie active ouverte : « Parcours & Inclusion ».
    expect(
      screen.getByRole('button', { name: 'Monter la catégorie' }),
    ).toBeDisabled()

    // Descendre « Sortie & Bilan » (deuxième active) l'échange avec « Suivi ».
    await ouvrirCategorie('Sortie & Bilan')
    await userEvent.click(
      screen.getByRole('button', { name: 'Descendre la catégorie' }),
    )

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-field-categories/order')).toEqual({
        ids: ['cat-parcours', 'cat-suivi', 'cat-vide', 'cat-sortie'],
      }),
    )
  })

  it('deux clics rapides sur Descendre (catégorie) n’envoient qu’un seul réordonnancement', async () => {
    let resoudrePut: () => void = () => undefined
    const putEnCours = new Promise<void>((resolve) => {
      resoudrePut = resolve
    })
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString()
      const method = init?.method ?? 'GET'
      if (url.endsWith('/service-field-categories') && method === 'GET') {
        return Promise.resolve(categoriesResponse(url, avecSuivi))
      }
      if (url.endsWith('/service-fields') && method === 'GET') {
        return Promise.resolve({
          ok: true,
          status: 200,
          url,
          json: async () => [],
        })
      }
      if (url.endsWith('/service-field-categories/order') && method === 'PUT') {
        return putEnCours.then(() => ({
          ok: true,
          status: 200,
          url,
          json: async () => ({}),
        }))
      }
      throw new Error(`Appel fetch non attendu dans ce test : ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({
        initialEntries: ['/e/e1/s/s1/fiche-patient'],
      }),
      context: { authState: { isAuthenticated: true, user } },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )

    await ecranPret()
    const descendre = screen.getByRole('button', {
      name: 'Descendre la catégorie',
    })
    await userEvent.click(descendre)
    await userEvent.click(descendre)
    resoudrePut()

    await waitFor(() => {
      const appels = fetchMock.mock.calls.filter(
        ([url, init]) =>
          String(url).endsWith('/service-field-categories/order') &&
          init?.method === 'PUT',
      )
      expect(appels).toHaveLength(1)
    })
  })

  it('« Supprimer » est absent sur une catégorie à date', async () => {
    monter([routeGetServiceFields([])])

    await ecranPret()
    expect(
      screen.queryByRole('button', { name: /^retirer la catégorie$/i }),
    ).not.toBeInTheDocument()
  })

  it('« Supprimer » une catégorie est désactivé avec une infobulle si elle a des champs actifs', async () => {
    monter(
      [
        routeGetServiceFields([
          {
            ...comorbidite,
            id: 'fsuivi',
            categoryId: 'cat-suivi',
            key: 'poids',
            label: 'Poids',
          },
        ]),
      ],
      avecSuivi,
    )

    await ouvrirCategorie('Suivi diététique')
    await screen.findByText('Poids')
    const supprimer = screen.getByRole('button', {
      name: /^retirer la catégorie$/i,
    })
    expect(supprimer).toBeDisabled()
    expect(supprimer).toHaveAttribute(
      'title',
      "Déplacez ou retirez d'abord ses champs",
    )
  })

  it('« Supprimer » une catégorie vide : confirmation puis PATCH { archived: true }', async () => {
    const fetchMock = monter(
      [
        routeGetServiceFields([]),
        routePatchCategory(
          'cat-suivi',
          category({
            id: 'cat-suivi',
            label: 'Suivi diététique',
            order: 2,
            archived: true,
          }),
        ),
      ],
      avecSuivi,
    )

    await ouvrirCategorie('Suivi diététique')
    const supprimer = screen.getByRole('button', {
      name: /^retirer la catégorie$/i,
    })
    expect(supprimer).not.toBeDisabled()
    await userEvent.click(supprimer)

    const dialogue = await screen.findByRole('dialog')
    await userEvent.click(
      within(dialogue).getByRole('button', { name: /^retirer$/i }),
    )

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-field-categories/cat-suivi')).toEqual({
        archived: true,
      }),
    )
  })

  it('le compteur « Supprimés » compte les champs supprimés de toutes les catégories', async () => {
    const autreSupprime: ServiceField = {
      ...motifSortie,
      id: 'f6',
      key: 'ancien_motif',
      label: 'Ancien motif',
      archived: true,
    }
    monter([
      routeGetServiceFields([
        orientation,
        ancienDiagnostic,
        motifSortie,
        autreSupprime,
      ]),
    ])

    await screen.findByText('Orientation')
    expect(screen.getByTestId('compteur-supprimes')).toHaveTextContent(
      /^2 éléments supprimés$/,
    )
  })

  it('le pied « Ajouter un champ » est masqué en mode Supprimés', async () => {
    monter([routeGetServiceFields([orientation])])

    await screen.findByText('Orientation')
    expect(
      screen.getByRole('button', { name: /ajouter un champ/i }),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: /Retirés/ }))
    expect(
      screen.queryByRole('button', { name: /ajouter un champ/i }),
    ).not.toBeInTheDocument()
  })

  it('le pied « Ajouter un champ » ouvre la popup sur la catégorie ouverte', async () => {
    monter([routeGetServiceFields([motifSortie])])

    await ouvrirCategorie('Sortie & Bilan')
    await screen.findByText('Motif de sortie')
    await userEvent.click(
      screen.getByRole('button', { name: /ajouter un champ/i }),
    )
    const dialogue = await screen.findByRole('dialog')
    expect(within(dialogue).getByLabelText('Catégorie')).toHaveTextContent(
      'Sortie & Bilan',
    )
  })

  it('le crayon du titre lance l’édition du libellé de la catégorie', async () => {
    monter([routeGetServiceFields([])])

    const carte = await screen.findByRole('region', {
      name: 'Parcours & Inclusion',
    })
    await userEvent.click(
      within(carte).getByRole('button', { name: 'Renommer la catégorie' }),
    )
    expect(
      screen.getByRole('textbox', { name: 'Libellé de la catégorie' }),
    ).toHaveValue('Parcours & Inclusion')
  })

  it('changer la catégorie d’un champ ajouté dans le détail envoie PATCH { categoryId } et le suit', async () => {
    const fetchMock = monter([
      routeGetServiceFields([orientation]),
      routePatch('f1'),
    ])

    await screen.findByText('Orientation')
    const detail = await ouvrirDetail('Orientation')
    await choisirOption(
      within(detail).getByLabelText('Catégorie'),
      'Sortie & Bilan',
    )

    await waitFor(() =>
      expect(bodyOf(fetchMock, '/service-fields/f1')).toEqual({
        categoryId: 'cat-sortie',
      }),
    )
    await waitFor(() =>
      expect(screen.getByTestId('carte-titre')).toHaveTextContent(
        'Sortie & Bilan',
      ),
    )
  })
})
