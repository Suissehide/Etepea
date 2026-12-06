import { VOIR_EN_TANT_QUE } from '../../main/interfaces/http/fastify/plugins/tenant.plugin'
import { buildTestApp, type TestApp } from './setup/app'
import { testDb, truncateAll } from './setup/db'
import {
  adminUrl,
  createEstablishment,
  createService,
  createUser,
  roleIdOf,
  signIn,
  tenantUrl,
} from './setup/fixtures'

describe('voir en tant que', () => {
  let t: TestApp
  let establishmentId: string
  let serviceId: string
  let lectureId: string
  let coordinateurId: string
  let roleAutreServiceId: string
  let admin: { access_token: string }
  let lecteur: { access_token: string }

  const ecrire = (cookies: { access_token: string }, roleId?: string) =>
    t.app.inject({
      method: 'POST',
      url: tenantUrl(establishmentId, serviceId, '/forbidden-week'),
      cookies,
      headers: roleId ? { [VOIR_EN_TANT_QUE]: roleId } : {},
      payload: { date: '2026-01-05' },
    })

  beforeAll(async () => {
    t = await buildTestApp()
    await truncateAll()
    const est = await createEstablishment()
    const service = await createService(est.id)
    const autre = await createService(est.id)
    establishmentId = est.id
    serviceId = service.id
    lectureId = await roleIdOf(serviceId, 'LECTURE')
    coordinateurId = await roleIdOf(serviceId, 'COORDINATEUR')
    roleAutreServiceId = await roleIdOf(autre.id, 'LECTURE')
    await createUser({
      email: 'admin@test.fr',
      memberships: [
        {
          establishmentId,
          role: 'ADMIN',
          services: [{ serviceId, role: 'COORDINATEUR' }],
        },
      ],
    })
    await createUser({
      email: 'lecteur@test.fr',
      memberships: [
        { establishmentId, services: [{ serviceId, role: 'LECTURE' }] },
      ],
    })
    admin = await signIn(t.app, 'admin@test.fr')
    lecteur = await signIn(t.app, 'lecteur@test.fr')
  })

  afterAll(async () => {
    await t.close()
    await testDb.$disconnect()
  })

  it('borne les permissions à celles du rôle simulé', async () => {
    expect((await ecrire(admin)).statusCode).not.toBe(403)
    expect((await ecrire(admin, lectureId)).statusCode).toBe(403)
    const lecture = await t.app.inject({
      method: 'GET',
      url: tenantUrl(establishmentId, serviceId, '/slot'),
      cookies: admin,
      headers: { [VOIR_EN_TANT_QUE]: lectureId },
    })
    expect(lecture.statusCode).toBe(200)
  })

  it("n'ajoute jamais de droit", async () => {
    expect((await ecrire(lecteur, coordinateurId)).statusCode).toBe(403)
  })

  it("refuse un rôle d'un autre service", async () => {
    expect((await ecrire(admin, roleAutreServiceId)).statusCode).toBe(404)
  })

  it("retire l'administration d'établissement", async () => {
    const res = await t.app.inject({
      method: 'GET',
      url: adminUrl(establishmentId, '/'),
      cookies: admin,
      headers: { [VOIR_EN_TANT_QUE]: lectureId },
    })
    expect(res.statusCode).toBe(404)
  })
})
