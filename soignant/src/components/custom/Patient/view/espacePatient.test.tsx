import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PatientPortalApi, type PortalStatus } from '@/api/patientPortal.api.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import { ctxRole } from '@/test/roles.ts'
import type { Patient } from '@/types/patient.ts'
import EspacePatient from './espacePatient.tsx'

vi.mock('@/api/patientPortal.api.ts', () => ({
  PatientPortalApi: {
    status: vi.fn(),
    shareDocument: vi.fn(),
    deleteDocument: vi.fn(),
    documentFile: vi.fn(),
    invite: vi.fn(),
    revoke: vi.fn(),
  },
}))
// Le rendu PDF du bilan n'a pas sa place ici.
vi.mock('../pdf/bilan-pdf-modal.tsx', () => ({ default: () => null }))

const patient = { id: 'p1', firstName: 'Michel', lastName: 'Durand' } as Patient

const compte: NonNullable<PortalStatus['account']> = {
  email: 'michel@test.fr',
  createdAt: '2026-11-01T10:00:00.000Z',
  revokedAt: null,
  lastLoginAt: '2026-12-15T17:42:00.000Z',
  termsAcceptedAt: '2026-11-05T10:00:00.000Z',
  termsVersion: 'v1',
  invitationPending: false,
}

const statut = (patch: Partial<PortalStatus> = {}): PortalStatus => ({
  account: compte,
  logs: [],
  caregivers: [],
  documents: [
    {
      id: 'd1',
      title: 'Programme de vos séances',
      fileName: 'programme.pdf',
      mimeType: 'application/pdf',
      sharedAt: '2026-12-14T09:00:00.000Z',
      readAt: '2026-12-14T18:05:00.000Z',
      sharedByName: 'Léo Couffinhal',
    },
    {
      id: 'd2',
      title: 'Consignes – Activité physique',
      fileName: 'consignes.pdf',
      mimeType: 'application/pdf',
      sharedAt: '2026-12-14T09:10:00.000Z',
      readAt: null,
      sharedByName: null,
    },
  ],
  patientEmail: 'michel@test.fr',
  ...patch,
})

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
  >
    {children}
  </QueryClientProvider>
)

describe('Espace patient de la fiche', () => {
  beforeEach(() => {
    useAuthStore.setState({
      context: {
        establishmentId: 'e1',
        serviceId: 's1',
        establishmentRole: 'MEMBER',
        ...ctxRole('COORDINATEUR'),
      },
    })
    vi.mocked(PatientPortalApi.status).mockReset().mockResolvedValue(statut())
  })
  afterEach(cleanup)

  it('montre l accès en bandeau et les documents en tableau, avec leur lecture', async () => {
    render(<EspacePatient patient={patient} rubrique="documents" />, {
      wrapper,
    })
    const bandeau = await screen.findByRole('region', {
      name: "Accès à l'espace patient",
    })
    expect(within(bandeau).getByText('Espace actif')).toBeInTheDocument()
    expect(
      within(bandeau).getByRole('button', { name: "Couper l'accès" }),
    ).toBeInTheDocument()
    const lignes = screen.getAllByRole('row').slice(1)
    expect(lignes).toHaveLength(2)
    expect(lignes[0]).toHaveTextContent('par Léo Couffinhal')
    expect(lignes[0]).toHaveTextContent(/Lu le 14\/12/)
    expect(lignes[1]).toHaveTextContent('Pas encore lu')
    expect(screen.getByText(/1 lu sur 2/)).toBeInTheDocument()
  })

  it('dépose un PDF depuis la fenêtre, titre prérempli par le nom du fichier', async () => {
    const u = userEvent.setup()
    vi.mocked(PatientPortalApi.shareDocument).mockResolvedValue(
      statut().documents[0] as PortalStatus['documents'][number],
    )
    render(<EspacePatient patient={patient} rubrique="documents" />, {
      wrapper,
    })
    await u.click(
      await screen.findByRole('button', { name: /Partager un document/ }),
    )
    await u.click(screen.getByRole('button', { name: 'Déposer un PDF…' }))
    const fenetre = await screen.findByRole('dialog')
    await u.upload(
      within(fenetre).getByLabelText('Fichier PDF'),
      new File(['%PDF-1.4'], 'ordonnance-kine.pdf', {
        type: 'application/pdf',
      }),
    )
    expect(
      within(fenetre).getByLabelText('Titre vu par le patient'),
    ).toHaveValue('ordonnance kine')
    await u.click(within(fenetre).getByRole('button', { name: 'Partager' }))
    await waitFor(() =>
      expect(PatientPortalApi.shareDocument).toHaveBeenCalledWith('p1', {
        title: 'ordonnance kine',
        fileName: 'ordonnance-kine.pdf',
        mimeType: 'application/pdf',
        base64: btoa('%PDF-1.4'),
      }),
    )
  })

  it('sans espace : invite d abord, et ne propose pas de partager', async () => {
    vi.mocked(PatientPortalApi.status).mockResolvedValue(
      statut({ account: null, documents: [] }),
    )
    render(<EspacePatient patient={patient} rubrique="documents" />, {
      wrapper,
    })
    expect(
      await screen.findByText("Pas encore d'espace patient"),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Inviter le patient' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Invitez Michel pour lui remettre ses documents/),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Partager un document/ }),
    ).not.toBeInTheDocument()
  })

  it('une rubrique sans objet retombe sur les documents', async () => {
    render(<EspacePatient patient={patient} rubrique="proches" />, {
      wrapper,
    })
    expect(await screen.findByText('Documents partagés')).toBeInTheDocument()
  })
})
