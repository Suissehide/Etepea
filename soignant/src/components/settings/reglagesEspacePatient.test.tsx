import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  PatientPortalApi,
  type PortalSettings,
} from '@/api/patientPortal.api.ts'
import { PdfAssetApi } from '@/api/pdfAsset.api.ts'
import { RolesApi } from '@/api/roles.api.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import { ctxRole, svcRole } from '@/test/roles.ts'
import type { User } from '@/types/auth.ts'
import { ReglagesEspacePatient } from './reglagesEspacePatient.tsx'

vi.mock('@/api/patientPortal.api.ts', () => ({
  PatientPortalApi: { updateSettings: vi.fn() },
}))
vi.mock('@/api/pdfAsset.api.ts', async (original) => ({
  ...(await original<typeof import('@/api/pdfAsset.api.ts')>()),
  PdfAssetApi: { getAll: vi.fn(), getBytes: vi.fn(), create: vi.fn() },
}))
vi.mock('@/api/roles.api.ts', () => ({ RolesApi: { getAll: vi.fn() } }))

const user: User = {
  id: 'u1',
  email: 'u1@b.fr',
  firstName: null,
  lastName: null,
  isSuperAdmin: false,
  establishments: [
    {
      id: 'e1',
      name: 'CHU de Bordeaux',
      role: 'MEMBER',
      services: [{ id: 's1', name: 'Cardio', ...svcRole('COORDINATEUR') }],
    },
  ],
}

const initial: PortalSettings = {
  id: 's1',
  name: 'Cardio',
  phone: '05 57 65 65 65',
  hours: null,
  absenceDelayHours: 24,
  color: null,
  logoId: null,
  absenceNotify: ['SESSION'],
  stats: { invites: 41, ouverts: 23, absences: 6 },
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
  >
    {children}
  </QueryClientProvider>
)

const envoye = () =>
  vi.mocked(PatientPortalApi.updateSettings).mock.lastCall?.[0]

describe('Réglages › Espace patient', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user,
      context: {
        establishmentId: 'e1',
        serviceId: 's1',
        establishmentRole: 'MEMBER',
        ...ctxRole('COORDINATEUR'),
      },
    })
    vi.mocked(PatientPortalApi.updateSettings)
      .mockReset()
      .mockImplementation((body) => Promise.resolve({ ...initial, ...body }))
    vi.mocked(PdfAssetApi.getAll).mockResolvedValue([])
    vi.mocked(RolesApi.getAll).mockResolvedValue([
      {
        id: 'r-coord',
        name: 'Coordinateur',
        preset: 'COORDINATEUR',
        permissions: [],
        memberCount: 1,
        archivedAt: null,
      },
    ])
  })
  afterEach(cleanup)

  it('une couleur choisie part aussitôt et colore l aperçu', async () => {
    const u = userEvent.setup()
    render(<ReglagesEspacePatient initial={initial} />, { wrapper })
    await u.click(screen.getByRole('button', { name: 'Violet' }))
    await waitFor(() => expect(envoye()?.color).toBe('violet'))
    expect(screen.getByRole('button', { name: 'Violet' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      screen
        .getByTestId('apercu-espace-patient')
        .style.getPropertyValue('--color-primary'),
    ).toBe('#7c3aed')
    expect(await screen.findByText('Enregistré')).toBeInTheDocument()
  })

  it('le téléphone part après une pause, et s affiche dans l aperçu', async () => {
    const u = userEvent.setup()
    render(<ReglagesEspacePatient initial={initial} />, { wrapper })
    const champ = screen.getByLabelText('Téléphone du service')
    await u.clear(champ)
    await u.type(champ, '05 00 00 00 00')
    expect(screen.getByText('Enregistrement…')).toBeInTheDocument()
    await waitFor(() => expect(envoye()?.phone).toBe('05 00 00 00 00'), {
      timeout: 2000,
    })
    expect(PatientPortalApi.updateSettings).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('apercu-espace-patient').textContent).toContain(
      '05 00 00 00 00',
    )
  })

  it('un délai hors bornes est signalé et ne part pas', async () => {
    const u = userEvent.setup()
    render(<ReglagesEspacePatient initial={initial} />, { wrapper })
    const champ = screen.getByLabelText('Délai')
    await u.clear(champ)
    await u.type(champ, '200')
    expect(screen.getByText('Délai entre 0 et 168 h')).toBeInTheDocument()
    expect(champ).toHaveAttribute('aria-invalid', 'true')
    await new Promise((r) => setTimeout(r, 900))
    expect(PatientPortalApi.updateSettings).not.toHaveBeenCalled()
  })

  it('les rôles du service s ajoutent aux personnes prévenues', async () => {
    const u = userEvent.setup()
    render(<ReglagesEspacePatient initial={initial} />, { wrapper })
    expect(
      screen.getByRole('button', { name: 'Soignants de la séance' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await u.click(await screen.findByRole('button', { name: 'Coordinateur' }))
    await waitFor(() =>
      expect(envoye()?.absenceNotify).toEqual(['SESSION', 'r-coord']),
    )
    expect(screen.getByText('23')).toBeInTheDocument()
    expect(screen.getByText(/41/)).toBeInTheDocument()
  })
})
