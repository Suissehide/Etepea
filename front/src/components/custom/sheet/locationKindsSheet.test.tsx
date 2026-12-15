import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LOCATION } from '@/constants/process.constant.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import { useToastStore } from '@/store/useToastStore.ts'
import { ctxRole } from '@/test/roles.ts'
import type { TenantContext } from '@/types/auth.ts'
import type { Location } from '@/types/location.ts'
import LocationKindsSheet from './locationKindsSheet.tsx'

const service: TenantContext = {
  establishmentId: 'e1',
  serviceId: 's1',
  establishmentRole: 'ADMIN',
  ...ctxRole('COORDINATEUR'),
}

const salle = (id: string, name: string, kind: string | null) =>
  ({ id, name, kind, capacity: 10 }) as Location

const SALLES = [
  salle('l1', 'Salle 1', 'Plateau technique'),
  salle('l2', 'Salle 2', 'Plateau technique'),
  salle('l3', 'Cuisine thérapeutique', 'Atelier'),
  salle('l4', 'Bureau 1', null),
]

const reponse = (json: unknown) => ({
  ok: true,
  status: 200,
  json: async () => json,
})

const monter = (kinds: string[], salles: Location[] = SALLES) => {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = input.toString()
    if (url.includes('/location/kinds') && init?.method === 'PUT') {
      const corps = JSON.parse(String(init.body)) as {
        kinds: { name: string }[]
      }
      return { ...reponse(corps.kinds.map((k) => k.name)), url }
    }
    if (init?.method === 'PATCH') {
      return { ...reponse({}), url }
    }
    if (url.includes('/location/kinds/tons')) {
      return { ...reponse({}), url }
    }
    if (url.includes('/location/kinds')) {
      return { ...reponse(kinds), url }
    }
    if (url.includes('/location')) {
      return { ...reponse(salles), url }
    }
    throw new Error(`Appel fetch non attendu : ${url}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  queryClient.setQueryData([LOCATION.GET_KINDS], kinds)
  queryClient.setQueryData([LOCATION.GET_KIND_TONS], {})
  queryClient.setQueryData([LOCATION.GET_ALL, false], salles)
  const onClose = vi.fn()
  render(
    <QueryClientProvider client={queryClient}>
      <LocationKindsSheet onClose={onClose} />
    </QueryClientProvider>,
  )
  const envoye = () => {
    const appel = fetchMock.mock.calls.find(([, i]) => i?.method === 'PUT')
    return JSON.parse(String(appel?.[1]?.body)).kinds
  }
  const patches = () =>
    fetchMock.mock.calls
      .filter(([, i]) => i?.method === 'PATCH')
      .map(([u, i]) => ({
        id: String(u).split('/location/')[1]?.split('?')[0],
        ...JSON.parse(String(i?.body)),
      }))
  return { fetchMock, onClose, envoye, patches }
}

const enregistrer = () =>
  userEvent.click(screen.getByRole('button', { name: /^enregistrer$/i }))

beforeEach(() => {
  useAuthStore.setState({ context: service })
  useToastStore.setState({ toasts: [] })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('LocationKindsSheet', () => {
  it('affiche pour chaque type le nombre de salles, et les salles sans type', () => {
    monter(['Plateau technique', 'Atelier', 'Salle de groupe'])

    expect(screen.getByText('2 salles')).toBeInTheDocument()
    expect(screen.getByText('1 salle')).toBeInTheDocument()
    expect(screen.getByText('aucune')).toBeInTheDocument()
    const sansType = screen.getByText('Salles sans type').parentElement
    expect(within(sansType as HTMLElement).getByText('1')).toBeInTheDocument()
  })

  it('un type supprimé reste visible, nomme ses salles, et « Garder » le rétablit', async () => {
    monter(['Plateau technique', 'Atelier'])

    await userEvent.click(
      screen.getByRole('button', { name: 'Supprimer Atelier' }),
    )

    expect(
      screen.getByText('1 salle n’aura plus de type : Cuisine thérapeutique.'),
    ).toBeInTheDocument()
    const sansType = screen.getByText('Salles sans type').parentElement
    expect(within(sansType as HTMLElement).getByText('2')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /garder/i }))
    expect(screen.getByLabelText('Type 2')).toHaveValue('Atelier')
  })

  it('n’envoie pas un type supprimé, et garde l’ordre des autres', async () => {
    const { envoye, onClose } = monter([
      'Plateau technique',
      'Atelier',
      'Salle de groupe',
    ])

    await userEvent.click(
      screen.getByRole('button', { name: 'Supprimer Atelier' }),
    )
    await enregistrer()

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(envoye()).toEqual([
      { name: 'Plateau technique', from: 'Plateau technique', ton: 'primaire' },
      { name: 'Salle de groupe', from: 'Salle de groupe', ton: 'alerte' },
    ])
  })

  it('annonce un renommage et l’envoie avec son ancien nom', async () => {
    const { envoye } = monter(['Plateau technique'])

    const champ = screen.getByLabelText('Type 1')
    await userEvent.clear(champ)
    await userEvent.type(champ, 'Plateau de rééducation')

    expect(
      screen.getByText(
        'Renommé : « Plateau technique » → « Plateau de rééducation » pour 2 salles',
      ),
    ).toBeInTheDocument()

    await enregistrer()
    await waitFor(() =>
      expect(envoye()).toEqual([
        {
          name: 'Plateau de rééducation',
          from: 'Plateau technique',
          ton: 'primaire',
        },
      ]),
    )
  })

  it('les flèches de la poignée changent l’ordre', async () => {
    const { envoye } = monter(['Plateau technique', 'Atelier'])

    screen.getByRole('button', { name: /Déplacer Atelier/ }).focus()
    await userEvent.keyboard('{ArrowUp}')
    await enregistrer()

    await waitFor(() =>
      expect(envoye().map((k: { name: string }) => k.name)).toEqual([
        'Atelier',
        'Plateau technique',
      ]),
    )
  })

  it('sans type, propose des suggestions qui s’ajoutent à la liste', async () => {
    monter([], [salle('l1', 'Salle 1', null)])

    expect(screen.getByText('Aucun type de salle')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Atelier' }))

    expect(screen.getByLabelText('Type 1')).toHaveValue('Atelier')
    expect(screen.queryByRole('button', { name: 'Atelier' })).toBeNull()
  })

  it('refuse un nom vide ou en double', async () => {
    const { fetchMock } = monter(['Atelier'])

    await userEvent.click(
      screen.getByRole('button', { name: /ajouter un type/i }),
    )
    await enregistrer()
    expect(
      screen.getByText('Chaque type a besoin d’un nom.'),
    ).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Type 2'), 'Atelier')
    await enregistrer()
    expect(
      screen.getByText('Deux types portent le même nom.'),
    ).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'PUT')).toBe(
      false,
    )
  })

  it('ajoute des salles à un type depuis sa ligne, et les écrit après les types', async () => {
    const { patches, onClose, fetchMock } = monter([
      'Plateau technique',
      'Atelier',
    ])

    await userEvent.click(
      screen.getByRole('button', { name: 'Salles de Atelier : 1 salle' }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: /ajouter une salle/i }),
    )
    await userEvent.click(
      screen.getByRole('menuitemcheckbox', { name: /Bureau 1/ }),
    )
    const salle2 = screen.getByRole('menuitemcheckbox', { name: /Salle 2/ })
    expect(salle2).toHaveTextContent('Plateau technique → modifier')
    await userEvent.click(salle2)

    const sansType = screen.getByText('Salles sans type').parentElement
    expect(within(sansType as HTMLElement).getByText('0')).toBeInTheDocument()
    expect(screen.getByText('3 salles')).toBeInTheDocument()

    await enregistrer()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(patches()).toEqual(
      expect.arrayContaining([
        { id: 'l4', kind: 'Atelier' },
        { id: 'l2', kind: 'Atelier' },
      ]),
    )
    const methodes = fetchMock.mock.calls.map(([, i]) => i?.method)
    expect(methodes.indexOf('PUT')).toBeLessThan(methodes.indexOf('PATCH'))
  })

  it('retirer une salle d’un type la laisse sans type', async () => {
    const { patches } = monter(['Plateau technique', 'Atelier'])

    await userEvent.click(
      screen.getByRole('button', { name: 'Salles de Atelier : 1 salle' }),
    )
    await userEvent.click(
      screen.getByRole('button', {
        name: 'Retirer Cuisine thérapeutique de Atelier',
      }),
    )
    await enregistrer()

    await waitFor(() => expect(patches()).toEqual([{ id: 'l3', kind: null }]))
  })

  it('la pastille de couleur ouvre les tons, et le ton choisi est envoyé', async () => {
    const { envoye } = monter(['Plateau technique', 'Atelier'])

    await userEvent.click(
      screen.getByRole('button', { name: 'Couleur de Atelier' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Rose' }))
    await enregistrer()

    await waitFor(() =>
      expect(envoye()).toEqual([
        {
          name: 'Plateau technique',
          from: 'Plateau technique',
          ton: 'primaire',
        },
        { name: 'Atelier', from: 'Atelier', ton: 'rose' },
      ]),
    )
  })
})
