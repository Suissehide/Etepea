import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import PanneauDuDocument from './panneau-du-document.tsx'

const props = {
  libelleRetour: 'Document patient',
  onRetour: vi.fn(),
  documentId: 'd1',
  colonne: null,
  pageCourante: null,
  selection: null,
  groupe: [],
  onChoisirElement: vi.fn(),
}

describe('PanneauDuDocument', () => {
  it('ouvre un autre document depuis le sélecteur', async () => {
    const onOuvrir = vi.fn()
    render(
      <PanneauDuDocument
        {...props}
        documents={[
          { id: 'd1', name: 'Programme' },
          { id: 'd2', name: 'Bilan' },
        ]}
        onOuvrir={onOuvrir}
      />,
    )
    await userEvent.click(
      screen.getByRole('combobox', { name: 'Changer de document' }),
    )
    await userEvent.click(await screen.findByRole('option', { name: 'Bilan' }))
    expect(onOuvrir).toHaveBeenCalledWith('d2')
  })

  it('ne montre pas de sélecteur pour un seul document', () => {
    render(
      <PanneauDuDocument
        {...props}
        documents={[{ id: 'd1', name: 'Programme' }]}
        onOuvrir={vi.fn()}
      />,
    )
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })
})
