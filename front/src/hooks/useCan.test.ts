import { afterEach, describe, expect, it } from 'vitest'

import { useAuthStore } from '../store/useAuthStore.ts'
import { ctxRole } from '../test/roles.ts'
import type { TenantContext, User } from '../types/auth.ts'
import { can, estCoordinateur } from './useCan.ts'

const context = (servicePermissions: TenantContext['servicePermissions']) =>
  ({
    establishmentId: 'e1',
    serviceId: 's1',
    establishmentRole: 'MEMBER',
    servicePermissions,
    soignantId: null,
  }) satisfies TenantContext

describe('can', () => {
  it('lit les permissions du rôle du contexte', () => {
    const ctx = context(['planning:read'])
    expect(can(ctx, 'planning:read')).toBe(true)
    expect(can(ctx, 'patient:read')).toBe(false)
  })

  it('refuse sans contexte ni permissions', () => {
    expect(can(null, 'planning:read')).toBe(false)
    expect(can(context(null), 'planning:read')).toBe(false)
  })

  it('l ajout depuis le dashboard est propre au coordinateur', () => {
    const base = context(null)
    const inter = { ...base, ...ctxRole('INTERVENANT') }
    expect(can(inter, 'appointment:create')).toBe(true)
    expect(can(inter, 'dashboard:write')).toBe(false)
    expect(
      can({ ...base, ...ctxRole('COORDINATEUR') }, 'dashboard:write'),
    ).toBe(true)
  })
})

describe('can, voir en tant que', () => {
  const simule = {
    establishmentId: 'e1',
    serviceId: 's1',
    roleId: 'r1',
    roleName: 'Lecture',
    permissions: ['planning:read', 'patient:write'],
  }
  afterEach(() => useAuthStore.getState().setVoirEnTantQue(null))

  it('borne aux droits du rôle sans jamais en ajouter', () => {
    useAuthStore.getState().setVoirEnTantQue(simule)
    const admin = {
      ...context(['planning:read', 'planning-slots:create']),
      establishmentRole: 'ADMIN' as const,
    }
    expect(can(admin, 'planning:read')).toBe(true)
    expect(can(admin, 'planning-slots:create')).toBe(false)
    expect(can(admin, 'patient:write')).toBe(false)
    expect(can(admin, 'roles:manage')).toBe(false)
  })

  it('ne touche pas un autre service', () => {
    useAuthStore.getState().setVoirEnTantQue(simule)
    const autre = { ...context(['planning-slots:create']), serviceId: 's2' }
    expect(can(autre, 'planning-slots:create')).toBe(true)
  })
})

describe('estCoordinateur', () => {
  afterEach(() => useAuthStore.setState({ voirEnTantQue: null }))

  const ctx = context(null)
  const user = (roleId: string | null, roleName: string): User => ({
    id: 'u',
    email: 'u@test.fr',
    firstName: null,
    lastName: null,
    isSuperAdmin: false,
    establishments: [
      {
        id: 'e1',
        name: 'E',
        role: roleId === null ? 'ADMIN' : 'MEMBER',
        services: [{ id: 's1', name: 'S', roleId, roleName, permissions: [] }],
      },
    ],
  })

  it('suit le rôle du service, l administrateur compris', () => {
    expect(estCoordinateur(user('r', 'Coordinateur'), ctx)).toBe(true)
    expect(estCoordinateur(user(null, 'Administrateur'), ctx)).toBe(true)
    expect(estCoordinateur(user('r', 'Secrétariat'), ctx)).toBe(false)
  })

  it('suit le rôle simulé', () => {
    const simule = { establishmentId: 'e1', serviceId: 's1', roleId: 'x' }
    useAuthStore.setState({
      voirEnTantQue: { ...simule, roleName: 'Intervenant', permissions: [] },
    })
    expect(estCoordinateur(user(null, 'Administrateur'), ctx)).toBe(false)
    useAuthStore.setState({
      voirEnTantQue: { ...simule, roleName: 'Coordinateur', permissions: [] },
    })
    expect(estCoordinateur(user('r', 'Secrétariat'), ctx)).toBe(true)
  })
})
