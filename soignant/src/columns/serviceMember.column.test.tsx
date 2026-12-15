import type { CellContext } from '@tanstack/react-table'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { Features } from '../components/table/features.ts'
import type { ServiceMember } from '../types/serviceMember.ts'
import type { Soignant } from '../types/soignant.ts'
import { getServiceMemberColumns } from './serviceMember.column.tsx'

vi.mock('../components/custom/popup/editServiceMemberForm.tsx', () => ({
  default: () => null,
}))

const membre = (soignantId: string | null): ServiceMember => ({
  id: 'm1',
  role: { id: 'r-inter', name: 'Intervenant' },
  soignantIds: soignantId ? [soignantId] : [],
  canTasks: false,
  user: {
    id: 'u1',
    email: 'a@b.fr',
    firstName: null,
    lastName: null,
    deactivatedAt: null,
    invitationStatus: null,
    invitationResendableAt: null,
  },
})

const rendreRole = (
  m: ServiceMember,
  soignants: Soignant[],
  {
    soiMeme,
    attribuable = true,
  }: { soiMeme?: string; attribuable?: boolean } = {},
) => {
  const onApplyDefaultRole = vi.fn()
  const colonne = getServiceMemberColumns({
    soignants,
    avecIdentifiant: false,
    soiMeme,
    onRemove: vi.fn(),
    onResendAccess: vi.fn(),
    isResending: () => false,
    onApplyDefaultRole,
    attribuable: () => attribuable,
  }).find((c) => c.id === 'role')
  const cell = colonne?.cell as (
    c: CellContext<Features, ServiceMember, unknown>,
  ) => React.ReactNode
  render(cell({ row: { original: m } } as never))
  return onApplyDefaultRole
}

describe('colonne Rôle des membres du service', () => {
  it('signale un rôle différent de celui du soignant et propose de l’appliquer', () => {
    const appliquer = rendreRole(membre('s1'), [
      { id: 's1', name: 'IDE SMCP', defaultRoleId: 'r-equipe' },
    ])
    expect(screen.getByText('Rôle différent de IDE SMCP')).toBeTruthy()
    screen.getByRole('button', { name: 'Appliquer le rôle par défaut' }).click()
    expect(appliquer).toHaveBeenCalledWith(expect.anything(), 'r-equipe')
  })

  it('n’affiche rien quand les rôles concordent', () => {
    rendreRole(membre('s1'), [
      { id: 's1', name: 'IDE SMCP', defaultRoleId: 'r-inter' },
    ])
    expect(screen.queryByText(/Rôle différent/)).toBeNull()
  })

  it('n’affiche rien sans rôle par défaut ni sans soignant', () => {
    rendreRole(membre('s1'), [{ id: 's1', name: 'IDE', defaultRoleId: null }])
    expect(screen.queryByText(/Rôle différent/)).toBeNull()
    rendreRole(membre(null), [])
    expect(screen.queryByText(/Rôle différent/)).toBeNull()
  })

  it.each([
    ['sur sa propre ligne', { soiMeme: 'u1' }],
    ['pour un rôle hors de ses droits', { attribuable: false }],
  ])('ne propose pas d’appliquer le rôle par défaut %s', (_, options) => {
    rendreRole(
      membre('s1'),
      [{ id: 's1', name: 'IDE SMCP', defaultRoleId: 'r-equipe' }],
      options,
    )
    expect(screen.getByText('Rôle différent de IDE SMCP')).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Appliquer le rôle par défaut' }),
    ).toBeNull()
  })
})

describe('colonne Actions des membres du service', () => {
  const rendreActions = (m: ServiceMember) => {
    const onResendAccess = vi.fn()
    const colonne = getServiceMemberColumns({
      soignants: [],
      avecIdentifiant: false,
      soiMeme: 'moi',
      onRemove: vi.fn(),
      onResendAccess,
      isResending: () => false,
      onApplyDefaultRole: vi.fn(),
      attribuable: () => true,
    }).find((c) => c.id === 'actions')
    const cell = colonne?.cell as (
      c: CellContext<Features, ServiceMember, unknown>,
    ) => React.ReactNode
    render(cell({ row: { original: m } } as never))
    return onResendAccess
  }

  it('renvoie le lien de l application à un compte actif', () => {
    const m = membre(null)
    const renvoyer = rendreActions(m)
    screen
      .getByRole('button', {
        name: "Renvoyer le lien de l'application par e-mail",
      })
      .click()
    expect(renvoyer).toHaveBeenCalledWith(m)
  })

  it('renvoie l invitation à un compte jamais activé', () => {
    rendreActions({
      ...membre(null),
      user: { ...membre(null).user, invitationStatus: 'pending' },
    })
    expect(
      screen.getByRole('button', { name: "Renvoyer l'invitation" }),
    ).toBeTruthy()
  })

  it('n offre aucun renvoi à un compte désactivé', () => {
    rendreActions({
      ...membre(null),
      user: { ...membre(null).user, deactivatedAt: '2026-12-01T00:00:00Z' },
    })
    expect(screen.queryByRole('button', { name: /Renvoyer/ })).toBeNull()
  })
})
