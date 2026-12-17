import { buildTestApp, type TestApp } from './setup/app'
import { testDb, truncateAll } from './setup/db'
import {
  createEstablishment,
  createService,
  createUser,
  signIn,
  tenantUrl,
} from './setup/fixtures'

describe('infos du service', () => {
  let t: TestApp
  let url: string
  let coordinateur: { access_token: string }
  let lecture: { access_token: string }

  beforeAll(async () => {
    t = await buildTestApp()
    await truncateAll()
    const est = await createEstablishment()
    const service = await createService(est.id, 'Cardio')
    url = tenantUrl(est.id, service.id, '/service-info')
    const membre = (email: string, role: 'COORDINATEUR' | 'LECTURE') =>
      createUser({
        email,
        memberships: [
          {
            establishmentId: est.id,
            services: [{ serviceId: service.id, role }],
          },
        ],
      })
    await membre('coord@test.fr', 'COORDINATEUR')
    await membre('lecture@test.fr', 'LECTURE')
    coordinateur = await signIn(t.app, 'coord@test.fr')
    lecture = await signIn(t.app, 'lecture@test.fr')
  })

  afterAll(async () => {
    await t.close()
    await testDb.$disconnect()
  })

  it('enregistre l encart et le rend lisible par toute l equipe', async () => {
    const payload = {
      infoEnabled: true,
      infoTitle: 'Infos du service',
      infoTitleColor: '#dc2626',
      infoTitleSize: 'large',
      infoTitleStyle: 'italic',
      infoText: 'Réunion le mardi, **poste 41020**.',
    }
    const patch = await t.app.inject({
      method: 'PATCH',
      url,
      cookies: coordinateur,
      payload,
    })
    expect(patch.statusCode).toBe(200)

    const lu = await t.app.inject({ method: 'GET', url, cookies: lecture })
    expect(lu.json()).toEqual(payload)
  })

  it('compte les 300 caracteres sur le texte visible, pas sur le balisage', async () => {
    const envoyer = (infoText: string) =>
      t.app.inject({
        method: 'PATCH',
        url,
        cookies: coordinateur,
        payload: {
          infoEnabled: true,
          infoTitle: null,
          infoTitleColor: null,
          infoTitleSize: 'small',
          infoTitleStyle: 'bold',
          infoText,
        },
      })
    expect(
      (await envoyer(`**${'a'.repeat(290)}** [lien](https://exemple.fr)`))
        .statusCode,
    ).toBe(200)
    expect((await envoyer('a'.repeat(301))).statusCode).toBe(400)
  })

  it('refuse une couleur de titre qui n est pas un hexadecimal', async () => {
    const patch = await t.app.inject({
      method: 'PATCH',
      url,
      cookies: coordinateur,
      payload: {
        infoEnabled: true,
        infoTitle: null,
        infoTitleColor: 'red; background: url(x)',
        infoTitleSize: 'small',
        infoTitleStyle: 'bold',
        infoText: null,
      },
    })
    expect(patch.statusCode).toBe(400)
  })

  it('refuse la modification a la lecture seule', async () => {
    const patch = await t.app.inject({
      method: 'PATCH',
      url,
      cookies: lecture,
      payload: {
        infoEnabled: false,
        infoTitle: null,
        infoTitleColor: null,
        infoTitleSize: 'small',
        infoTitleStyle: 'bold',
        infoText: null,
      },
    })
    expect(patch.statusCode).toBe(403)
  })
})
