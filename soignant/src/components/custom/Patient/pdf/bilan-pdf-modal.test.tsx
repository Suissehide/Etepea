import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useAuthStore } from '@/store/useAuthStore.ts'
import { ctxRole } from '@/test/roles.ts'
import type { Patient } from '@/types/patient.ts'
import BilanPdfModal from './bilan-pdf-modal.tsx'

const mutate = vi.fn()

vi.mock('@react-pdf/renderer', () => ({
  PDFDownloadLink: ({
    children,
  }: {
    children: (etat: { loading: boolean }) => React.ReactNode
  }) => children({ loading: false }),
  PDFViewer: () => null,
  pdf: () => ({ toBlob: async () => new Blob() }),
}))
vi.mock('./bilan.pdf.tsx', () => ({ default: () => null }))
vi.mock('@/queries/useCompetence.ts', () => ({
  useBilanQuery: () => ({
    bilan: { diagnostics: [], education: { suiteProposee: 'Ancienne' } },
  }),
  useCompetencesQuery: () => ({ competences: [] }),
  useEducationMutation: () => ({ mutate, isPending: false, isError: false }),
}))
vi.mock('@/queries/useDiagnosticEducatif.ts', () => ({
  useDiagnosticTemplatesQuery: () => ({ templates: [] }),
}))
vi.mock('@/queries/useSlot.ts', () => ({
  usePatientSlotsQuery: () => ({ slots: [] }),
}))
vi.mock('@/queries/useThematic.ts', () => ({
  useThematicQueries: () => ({ thematics: [] }),
}))
vi.mock('@/queries/usePatientPortal.ts', () => ({
  usePatientPortalQuery: () => ({ data: undefined }),
  usePatientPortalMutations: () => ({ share: {}, remove: {} }),
  usePatientPortalSettingsQuery: () => ({ data: undefined }),
}))

const patient = { id: 'p1', firstName: 'Michel', lastName: 'Durand' } as Patient

describe('Bilan éducatif : suite proposée', () => {
  beforeEach(() => {
    mutate.mockReset()
    useAuthStore.setState({
      context: {
        establishmentId: 'e1',
        serviceId: 's1',
        establishmentRole: 'MEMBER',
        ...ctxRole('COORDINATEUR'),
      },
    })
  })

  it('s enregistre après une pause de frappe, sans quitter le champ', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BilanPdfModal onClose={vi.fn()} patient={patient} />
      </QueryClientProvider>,
    )
    const champ = screen.getByRole('textbox', { name: 'Suite proposée' })
    expect(champ).toHaveValue('Ancienne')
    await userEvent.clear(champ)
    await userEvent.type(champ, 'Rappel dans 3 mois')
    expect(screen.getByText('Enregistrement…')).toBeInTheDocument()
    expect(champ).toHaveFocus()
    await waitFor(
      () =>
        expect(mutate).toHaveBeenLastCalledWith(
          expect.objectContaining({ suiteProposee: 'Rappel dans 3 mois' }),
        ),
      { timeout: 2000 },
    )
    expect(mutate).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Enregistré')).toBeInTheDocument()
  })
})
