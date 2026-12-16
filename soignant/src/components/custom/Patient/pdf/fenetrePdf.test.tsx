import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ClipboardList } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'

import { PatientPortalApi } from '@/api/patientPortal.api.ts'
import { FenetrePdf, RemiseEspacePatient } from './fenetrePdf.tsx'

// L'aperçu PDF n'existe pas sous jsdom.
vi.mock('@react-pdf/renderer', () => ({
  PDFViewer: () => null,
  pdf: () => ({ toBlob: async () => new Blob() }),
}))

vi.mock('@/api/patientPortal.api.ts', () => ({
  PatientPortalApi: {
    status: vi.fn(),
    shareDocument: vi.fn(),
    deleteDocument: vi.fn(),
  },
}))

const monter = () => {
  const onClose = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FenetrePdf
        actions={<button type="button">Télécharger le PDF</button>}
        document={null}
        icone={ClipboardList}
        onClose={onClose}
        reglages={<p>Réglages</p>}
        sousTitre="DURAND Michel"
        titre="Bilan éducatif"
        vide="Préparation…"
      />
    </QueryClientProvider>,
  )
  return onClose
}

describe('Fenêtre des documents PDF', () => {
  it('est une vraie fenêtre, titrée, que la touche Échap ferme', async () => {
    const onClose = monter()
    expect(
      screen.getByRole('dialog', { name: /Bilan éducatif/ }),
    ).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('se ferme aussi par la croix', async () => {
    const onClose = monter()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('une nouvelle version remplace l ancienne dans l espace du patient', async () => {
    const doc = (id: string, readAt: string | null) => ({
      id,
      title: 'Bilan éducatif',
      fileName: 'bilan.pdf',
      mimeType: 'application/pdf',
      sharedAt: '2026-12-14T09:00:00.000Z',
      readAt,
    })
    vi.mocked(PatientPortalApi.status).mockResolvedValue({
      account: { revokedAt: null },
      documents: [doc('d2', null), doc('d1', '2026-12-15T09:00:00.000Z')],
    } as never)
    vi.mocked(PatientPortalApi.shareDocument).mockResolvedValue(doc('d3', null))
    vi.mocked(PatientPortalApi.deleteDocument).mockResolvedValue(null)
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RemiseEspacePatient
          document={<span />}
          fileName="bilan.pdf"
          patientId="p1"
          pret
          titre="Bilan éducatif"
        />
      </QueryClientProvider>,
    )
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Remplacer par cette version',
      }),
    )
    await vi.waitFor(() =>
      expect(PatientPortalApi.deleteDocument).toHaveBeenCalledTimes(2),
    )
    expect(PatientPortalApi.shareDocument).toHaveBeenCalledTimes(1)
    expect(PatientPortalApi.deleteDocument).toHaveBeenCalledWith('p1', 'd2')
    expect(PatientPortalApi.deleteDocument).toHaveBeenCalledWith('p1', 'd1')
  })
})
