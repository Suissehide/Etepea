import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import SoignantSheet from './soignantSheet.tsx'

const renderSheet = (canLinkAccounts: boolean) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SoignantSheet
        soignant={{ id: 's1', name: 'Léa' } as never}
        thematics={[]}
        thematicOptions={[]}
        members={[]}
        canLinkAccounts={canLinkAccounts}
      />
    </QueryClientProvider>,
  )

describe('SoignantSheet', () => {
  it('cache le rattachement des comptes sans service-members:manage', () => {
    renderSheet(false)
    expect(screen.getByLabelText('Nom')).toHaveValue('Léa')
    expect(screen.queryByText('Comptes rattachés')).toBeNull()
  })

  it('le montre avec service-members:manage', () => {
    renderSheet(true)
    expect(screen.getByText('Comptes rattachés')).toBeInTheDocument()
  })
})
