import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type { Member } from '@/types/member.ts'
import type { Role } from '@/types/role.ts'
import { useAVerifier } from './useAVerifier.ts'

const membre = (
  id: string,
  role: Member['role'],
  user: Partial<Member['user']>,
  serviceMemberships: Member['serviceMemberships'],
): Member => ({
  id,
  role,
  user: {
    id,
    email: `${id}@chu.fr`,
    firstName: null,
    lastName: null,
    deactivatedAt: null,
    invitationStatus: null,
    invitationResendableAt: null,
    dormant: false,
    ...user,
  },
  serviceMemberships,
})

const role = (id: string, preset: Role['preset']): Role => ({
  id,
  name: id,
  preset,
  permissions: [],
  memberCount: 0,
  archivedAt: null,
})

vi.mock('@/api/members.api.ts', () => ({
  MembersApi: {
    getAll: () =>
      Promise.resolve([
        membre('admin', 'ADMIN', {}, []),
        membre('invite', 'MEMBER', { invitationStatus: 'pending' }, [
          { serviceId: 'A', roleId: 'A-coord', soignantIds: [] },
        ]),
        membre('expire', 'MEMBER', { invitationStatus: 'expired' }, [
          { serviceId: 'A', roleId: 'A-int', soignantIds: [] },
        ]),
        membre('dormeur', 'MEMBER', { dormant: true }, [
          { serviceId: 'B', roleId: 'B-int', soignantIds: ['s1'] },
        ]),
        membre('seul', 'MEMBER', {}, []),
        membre(
          'invite-sans-service',
          'MEMBER',
          { invitationStatus: 'pending' },
          [],
        ),
      ]),
  },
}))
vi.mock('@/api/services.api.ts', () => ({
  ServicesApi: {
    getAll: () =>
      Promise.resolve([
        { id: 'A', name: 'SMR', createdAt: '', deactivatedAt: null },
        { id: 'B', name: 'Diabète', createdAt: '', deactivatedAt: null },
        { id: 'C', name: 'Fermé', createdAt: '', deactivatedAt: '2026-01-01' },
      ]),
  },
}))
vi.mock('@/api/grants.api.ts', () => ({
  EstablishmentGrantsApi: { getAll: () => Promise.resolve([]) },
}))
vi.mock('@/api/roles.api.ts', () => ({
  RolesApi: {
    getForService: (s: string) =>
      Promise.resolve([
        role(`${s}-coord`, 'COORDINATEUR'),
        role(`${s}-int`, 'INTERVENANT'),
      ]),
  },
}))

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    {children}
  </QueryClientProvider>
)

describe('useAVerifier (MDS-60)', () => {
  it('relève chaque incohérence de configuration, et elles seules', async () => {
    const { result } = renderHook(() => useAVerifier('E'), { wrapper })
    await waitFor(() =>
      expect(result.current.map((p) => p.cle)).toContain('sans-coordinateur-B'),
    )
    expect(
      Object.fromEntries(result.current.map((p) => [p.cle, p.texte])),
    ).toEqual({
      'seul-admin':
        'Un seul administrateur : personne pour débloquer son compte',
      'sans-coordinateur-B': 'Diabète : aucun coordinateur',
      'sans-soignant-A': 'SMR : 1 intervenant sans soignant rattaché',
      invitations: '2 invitations sans réponse',
      'liens-expires': "1 lien d'invitation expiré",
      'sans-service': '1 membre sans service',
      inactifs: '1 compte sans connexion depuis plus de 6 mois',
    })
  })

  it('ne lit rien tant qu il est désactivé', () => {
    const { result } = renderHook(() => useAVerifier('E', { enabled: false }), {
      wrapper,
    })
    expect(result.current).toEqual([])
  })
})
