import { buildTestApp, type TestApp } from './setup/app'
import { testDb, truncateAll } from './setup/db'
import {
  createEstablishment,
  createService,
  createUser,
  signIn,
  tenantUrl,
} from './setup/fixtures'

type Cookies = { access_token: string }

// Un parcours naît en brouillon, se publie, et peut repasser en brouillon.
describe('parcours en brouillon', () => {
  let testApp: TestApp
  let establishmentId: string
  let serviceId: string
  let cookies: Cookies

  const inject = (
    method: 'GET' | 'POST' | 'PATCH',
    path: string,
    payload?: unknown,
  ) =>
    testApp.app.inject({
      method,
      url: tenantUrl(establishmentId, serviceId, path),
      cookies,
      ...(payload === undefined ? {} : { payload: payload as never }),
    })

  const createTemplate = async (name: string) => {
    const res = await inject('POST', '/pathway-template', {
      name,
      color: '#123456',
      mainTag: name,
      slotTemplateIDs: [],
    })
    expect(res.statusCode).toBe(201)
    return res.json() as { id: string; draft: boolean; publishedAt?: string }
  }

  beforeAll(async () => {
    await truncateAll()
    const establishment = await createEstablishment('E-BROUILLON')
    establishmentId = establishment.id
    const service = await createService(establishmentId, 'S-BROUILLON')
    serviceId = service.id
    await createUser({
      email: 'coordinateur@brouillon.fr',
      memberships: [
        {
          establishmentId,
          role: 'MEMBER',
          services: [{ serviceId, role: 'COORDINATEUR' }],
        },
      ],
    })
    testApp = await buildTestApp()
    cookies = await signIn(testApp.app, 'coordinateur@brouillon.fr')
  })

  afterAll(async () => {
    await testApp.close()
    await testDb.$disconnect()
  })

  it('crée le parcours en brouillon, la copie aussi', async () => {
    const created = await createTemplate('BR-A')
    expect(created.draft).toBe(true)
    expect(created.publishedAt ?? null).toBeNull()

    const copy = await inject(
      'POST',
      `/pathway-template/${created.id}/duplicate`,
    )
    expect(copy.statusCode).toBe(201)
    expect(copy.json().draft).toBe(true)
  })

  it('publie puis repasse en brouillon', async () => {
    const { id } = await createTemplate('BR-B')

    const published = await inject(
      'PATCH',
      `/pathway-template/${id}/publication`,
      { draft: false },
    )
    expect(published.statusCode).toBe(200)
    expect(published.json().draft).toBe(false)
    expect(published.json().publishedAt).toBeTruthy()

    const back = await inject('PATCH', `/pathway-template/${id}/publication`, {
      draft: true,
    })
    expect(back.statusCode).toBe(200)
    expect(back.json().draft).toBe(true)
    expect(back.json().publishedAt ?? null).toBeNull()
  })

  it("la mise à jour classique ne touche pas l'état", async () => {
    const { id } = await createTemplate('BR-C')
    const res = await inject('PATCH', `/pathway-template/${id}`, {
      name: 'BR-C2',
      draft: false,
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().draft).toBe(true)
  })

  it("expose l'état sur le parcours des créneaux, et masque les brouillons du suivi", async () => {
    const { id } = await createTemplate('BR-D')
    const startDate = new Date('2027-03-08T09:00:00.000Z')
    const pathway = await testDb.pathway.create({
      data: { startDate, templateID: id, serviceId, establishmentId },
    })
    await testDb.slot.create({
      data: {
        startDate,
        endDate: new Date('2027-03-08T10:00:00.000Z'),
        pathwayID: pathway.id,
        isIndividual: false,
        capacity: 10,
        color: '#fff',
        serviceId,
        establishmentId,
      },
    })

    const slots = await inject(
      'GET',
      '/slot?from=2027-03-08T00:00:00.000Z&to=2027-03-09T00:00:00.000Z',
    )
    expect(slots.statusCode).toBe(200)
    expect(slots.json()[0].pathway.template.draft).toBe(true)

    const tracking = () => inject('GET', '/pathway/tracking?year=2027&month=3')
    const enBrouillon = await tracking()
    expect(enBrouillon.statusCode).toBe(200)
    expect(JSON.stringify(enBrouillon.json())).not.toContain(pathway.id)

    await inject('PATCH', `/pathway-template/${id}/publication`, {
      draft: false,
    })
    const publie = await tracking()
    expect(JSON.stringify(publie.json())).toContain(pathway.id)
  })
})
