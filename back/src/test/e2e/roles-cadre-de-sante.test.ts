import { buildTestApp, type TestApp } from './setup/app'
import { testDb, truncateAll } from './setup/db'
import {
  createEstablishment,
  createService,
  createUser,
  signIn,
  tenantUrl,
} from './setup/fixtures'

// Cadre de santé : planifie et règle les indicateurs, sans modèles de parcours ni Pilotage.
describe('rôle sans modèles de parcours ni Pilotage', () => {
  let t: TestApp
  let E: string
  let A: string
  let cadre: { access_token: string }

  beforeAll(async () => {
    t = await buildTestApp()
    await truncateAll()
    E = (await createEstablishment('CHU')).id
    A = (await createService(E, 'CEPTA')).id
    const role = await testDb.serviceRoleDef.create({
      data: {
        name: 'Cadre de santé',
        permissions: [
          'planning:read',
          'planning-slots:create',
          'planning-slots:update',
          'planning-slots:delete',
          'planning-pathways:write',
          'forbidden-weeks:write',
          'planning:restore',
          'stats:write',
        ],
        serviceId: A,
        establishmentId: E,
      },
    })
    await createUser({
      email: 'cadre@test.fr',
      memberships: [
        {
          establishmentId: E,
          services: [{ serviceId: A, role: 'LECTURE', roleId: role.id }],
        },
      ],
    })
    cadre = await signIn(t.app, 'cadre@test.fr')
  })

  afterAll(async () => {
    await t.close()
    await testDb.$disconnect()
  })

  const call = (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    payload?: object,
  ) =>
    t.app.inject({
      method,
      url: tenantUrl(E, A, path),
      cookies: cadre,
      payload,
    })

  it('lit les jeux d indicateurs, le catalogue et les réglages de l Activité avec stats:write seul', async () => {
    expect((await call('GET', '/indicator-sets')).statusCode).toBe(200)
    expect((await call('GET', '/indicator-catalog')).statusCode).toBe(200)
    expect((await call('GET', '/activity-settings')).statusCode).toBe(200)
  })

  it('ne configure pas le cycle de semaines ni ne met à jour les parcours (403)', async () => {
    const cycle = await call('PUT', '/planning-cycle', {
      startOfWeek: '2026-01-05',
      weekCount: 4,
    })
    expect(cycle.statusCode).toBe(403)
    expect((await call('DELETE', '/planning-cycle')).statusCode).toBe(403)
    const maj = await call('POST', '/pathway/regenerate', {
      pathwayTemplateIDs: ['cjld2cjxh0000qzrmn831i7rn'],
      fromDate: '2026-01-05',
    })
    expect(maj.statusCode).toBe(403)
  })
})
