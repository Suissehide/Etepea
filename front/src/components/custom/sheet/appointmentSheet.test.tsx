import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useAuthStore } from '@/store/useAuthStore.ts'
import { ctxRole } from '@/test/roles.ts'
import AppointmentSheet from './appointmentSheet.tsx'

const rendezVous = {
  id: 'apt-1',
  startDate: '2026-11-26T09:00:00.000Z',
  endDate: '2026-11-26T10:00:00.000Z',
  thematicId: null,
  type: 'individual',
  slot: {
    id: 'slot-1',
    isIndividual: false,
    capacity: 4,
  },
  appointmentPatients: [
    {
      id: 'ap1',
      status: 'yes',
      transmissionNotes: 'Bonne séance',
      convocationSent: true,
      patient: { id: 'p1', firstName: 'Sabrina', lastName: 'Bernadet' },
    },
  ],
}

const monter = async (
  role: 'LECTURE' | 'COORDINATEUR' = 'LECTURE',
  readOnly = false,
) => {
  useAuthStore.setState({
    isAuthenticated: true,
    context: {
      establishmentId: 'e1',
      serviceId: 's1',
      establishmentRole: 'MEMBER',
      ...ctxRole(role),
      soignantId: null,
    },
  })
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const url = input.toString()
      const body = new URL(url).pathname.endsWith('/appointment/apt-1')
        ? rendezVous
        : []
      return Promise.resolve({
        ok: true,
        status: 200,
        url,
        json: async () => body,
      })
    }),
  )
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <AppointmentSheet
          open
          setOpen={() => undefined}
          eventID="apt-1"
          readOnly={readOnly}
        />
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  await act(() => router.load())
  return router
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fiche rendez-vous sans appointment:write', () => {
  it('se lit : la ligne se déplie et mène au patient, sans geste d écriture', async () => {
    const router = await monter()
    const deplier = await screen.findByRole('button', { name: 'Déplier' })
    expect(deplier).toBeEnabled()
    await userEvent.click(deplier)
    expect(await screen.findByLabelText('Notes de transmission')).toHaveValue(
      'Bonne séance',
    )
    expect(screen.getByLabelText('Notes de transmission')).toBeDisabled()

    expect(
      screen.queryByRole('button', { name: 'Retirer le patient' }),
    ).toBeNull()
    expect(screen.queryByRole('button', { name: 'Mettre à jour' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Supprimer' })).toBeNull()
    expect(screen.queryByText('Ajouter des patients')).toBeNull()
    expect(screen.getByLabelText('Convocation envoyée')).toBeDisabled()

    await userEvent.click(
      screen.getByRole('button', { name: 'Voir le patient' }),
    )
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/patient/p1'),
    )
  })
})

describe('fiche rendez-vous en lecture seule (Dashboard)', () => {
  it('reste fermée aux gestes d écriture malgré appointment:write', async () => {
    await monter('COORDINATEUR', true)
    expect(await screen.findByLabelText('Convocation envoyée')).toBeDisabled()
    expect(screen.getByRole('combobox', { name: 'Type' })).toHaveAttribute(
      'data-disabled',
    )
    expect(screen.getByRole('combobox', { name: 'Salle' })).toHaveAttribute(
      'data-disabled',
    )
    expect(screen.queryByRole('button', { name: 'Supprimer' })).toBeNull()
    expect(screen.queryByText('Ajouter des patients')).toBeNull()
  })
})

describe('fiche rendez-vous avec appointment:write', () => {
  it('le nom du patient déplie la ligne sans quitter le rendez-vous', async () => {
    const router = await monter()
    await userEvent.click(
      await screen.findByRole('button', { name: /Bernadet Sabrina/ }),
    )
    expect(await screen.findByLabelText('Notes de transmission')).toHaveValue(
      'Bonne séance',
    )
    expect(router.state.location.pathname).not.toBe('/patient/p1')
  })

  it('la note de transmission se lit au survol de son icône', async () => {
    await monter()
    await userEvent.hover(
      await screen.findByRole('button', { name: 'Note de transmission' }),
    )
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Bonne séance')
  })

  it('présence en trois états, raison de refus, et enregistrement', async () => {
    await monter('COORDINATEUR')
    const presence = await screen.findByLabelText('Présence')
    await userEvent.click(within(presence).getByText('Non venu'))
    await userEvent.click(screen.getByRole('button', { name: 'Déplier' }))
    await userEvent.type(screen.getByLabelText('Raison de refus'), 'Malade')
    await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour' }))

    await waitFor(() => {
      const appel = vi
        .mocked(fetch)
        .mock.calls.find(([, init]) => init?.method && init.method !== 'GET')
      expect(JSON.parse(String(appel?.[1]?.body))).toMatchObject({
        appointmentPatients: [
          expect.objectContaining({
            status: 'no',
            rejectionReason: 'Malade',
            convocationSent: true,
          }),
        ],
      })
    })
  })

  it('« — » remet la présence à non renseigné', async () => {
    await monter('COORDINATEUR')
    const presence = await screen.findByLabelText('Présence')
    await userEvent.click(within(presence).getByLabelText('Non renseigné'))
    await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => {
      const appel = vi
        .mocked(fetch)
        .mock.calls.find(([, init]) => init?.method && init.method !== 'GET')
      expect(
        JSON.parse(String(appel?.[1]?.body)).appointmentPatients[0].status,
      ).toBe('')
    })
  })
})
