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
type Sub = { id: string; name: string; duration: number; role: string | null }

describe('sous-thematiques', () => {
  let testApp: TestApp
  let establishmentId: string
  let serviceId: string
  let autreServiceId: string
  let cookies: Cookies
  let thA: string
  let thB: string
  let slotA: string

  const url = (path: string, service = serviceId) =>
    tenantUrl(establishmentId, service, path)

  beforeAll(async () => {
    await truncateAll()
    establishmentId = (await createEstablishment('E-SOUS')).id
    serviceId = (await createService(establishmentId, 'S-SOUS')).id
    autreServiceId = (await createService(establishmentId, 'S-AUTRE')).id
    await createUser({
      email: 'coord@sous.fr',
      memberships: [
        {
          establishmentId,
          role: 'MEMBER',
          services: [
            { serviceId, role: 'COORDINATEUR' },
            { serviceId: autreServiceId, role: 'COORDINATEUR' },
          ],
        },
      ],
    })
    const tenant = { serviceId, establishmentId }
    thA = (await testDb.thematic.create({ data: { ...tenant, name: 'A' } })).id
    thB = (await testDb.thematic.create({ data: { ...tenant, name: 'B' } })).id
    const modele = await testDb.slotTemplate.create({
      data: {
        ...tenant,
        startTime: new Date('2026-04-01T09:00:00Z'),
        endTime: new Date('2026-04-01T11:00:00Z'),
        offsetDays: 0,
        isIndividual: true,
        color: '#fff',
        thematicId: thA,
      },
    })
    slotA = (
      await testDb.slot.create({
        data: {
          ...tenant,
          startDate: new Date('2030-04-01T09:00:00Z'),
          endDate: new Date('2030-04-01T11:00:00Z'),
          slotTemplateID: modele.id,
        },
      })
    ).id

    testApp = await buildTestApp()
    cookies = await signIn(testApp.app, 'coord@sous.fr')
  })

  afterAll(async () => {
    await testApp.close()
    await testDb.$disconnect()
  })

  const creer = (payload: object, service = serviceId) =>
    testApp.app.inject({
      method: 'POST',
      url: url('/sub-thematics', service),
      cookies,
      payload,
    })

  const rendezVous = (subThematicId: string) =>
    testApp.app.inject({
      method: 'POST',
      url: url('/appointment'),
      cookies,
      payload: {
        startDate: '2030-04-01T09:00:00Z',
        endDate: '2030-04-01T09:15:00Z',
        slotID: slotA,
        patientIDs: [],
        subThematicId,
      },
    })

  it('cree, liste avec ses thematiques, modifie, supprime et restaure', async () => {
    const res = await creer({
      name: 'A1',
      duration: 15,
      role: 'DIAGNOSTIC_EDUCATIF',
      thematicIDs: [thA, thB],
    })
    expect(res.statusCode).toBe(201)
    const a1 = res.json() as Sub & { thematics: { name: string }[] }
    expect(a1.thematics.map((t) => t.name).sort()).toEqual(['A', 'B'])

    const modif = await testApp.app.inject({
      method: 'PATCH',
      url: url(`/sub-thematics/${a1.id}`),
      cookies,
      payload: { duration: 20, thematicIDs: [thA] },
    })
    expect(modif.json()).toMatchObject({
      duration: 20,
      thematics: [{ id: thA }],
    })

    await testApp.app.inject({
      method: 'DELETE',
      url: url(`/sub-thematics/${a1.id}`),
      cookies,
    })
    const liste = (q = '') =>
      testApp.app
        .inject({ method: 'GET', url: url(`/sub-thematics${q}`), cookies })
        .then((r) => (r.json() as Sub[]).map((s) => s.name))
    expect(await liste()).not.toContain('A1')
    expect(await liste('?archived=true')).toContain('A1')

    await testApp.app.inject({
      method: 'PATCH',
      url: url(`/sub-thematics/${a1.id}`),
      cookies,
      payload: { archived: false },
    })
    expect(await liste()).toContain('A1')
  })

  it('une thematique creee avec des sous-thematiques les rattache', async () => {
    const sub = (await creer({ name: 'C1', duration: 20 })).json() as Sub
    const res = await testApp.app.inject({
      method: 'POST',
      url: url('/thematic'),
      cookies,
      payload: { name: 'C', subThematicIDs: [sub.id] },
    })
    expect(res.statusCode).toBe(201)
    const liens = await testDb.subThematicThematic.findMany({
      where: { subThematicId: sub.id },
    })
    expect(liens.map((l) => l.thematicId)).toEqual([res.json().id])
  })

  it('modifier une thematique remplace ses sous-thematiques', async () => {
    const d1 = (await creer({ name: 'D1', duration: 20 })).json() as Sub
    const d2 = (await creer({ name: 'D2', duration: 20 })).json() as Sub
    const th = (
      await testApp.app.inject({
        method: 'POST',
        url: url('/thematic'),
        cookies,
        payload: { name: 'D', subThematicIDs: [d1.id] },
      })
    ).json() as { id: string }
    const res = await testApp.app.inject({
      method: 'PATCH',
      url: url(`/thematic/${th.id}`),
      cookies,
      payload: { subThematicIDs: [d2.id] },
    })
    expect(res.statusCode).toBe(200)
    const liens = await testDb.subThematicThematic.findMany({
      where: { thematicId: th.id },
    })
    expect(liens.map((l) => l.subThematicId)).toEqual([d2.id])
  })

  it('un nom deja pris rend 409', async () => {
    await creer({ name: 'Doublon', duration: 30 })
    expect((await creer({ name: 'Doublon', duration: 30 })).statusCode).toBe(
      409,
    )
  })

  it('un rendez-vous accepte une sous-thematique de la thematique du creneau, refuse les autres', async () => {
    const ok = (
      await creer({ name: 'A2', duration: 30, thematicIDs: [thA] })
    ).json() as Sub
    const horsSujet = (
      await creer({ name: 'B1', duration: 30, thematicIDs: [thB] })
    ).json() as Sub

    const cree = await rendezVous(ok.id)
    expect(cree.statusCode).toBe(201)
    expect(cree.json()).toMatchObject({ subThematicId: ok.id })

    expect((await rendezVous(horsSujet.id)).statusCode).toBe(400)
  })

  it('isolation : la sous-thematique d un autre service est introuvable', async () => {
    const ailleurs = (
      await creer({ name: 'Ailleurs', duration: 30 }, autreServiceId)
    ).json() as Sub

    expect((await rendezVous(ailleurs.id)).statusCode).toBe(404)
    const patch = await testApp.app.inject({
      method: 'PATCH',
      url: url(`/sub-thematics/${ailleurs.id}`),
      cookies,
      payload: { name: 'Vol' },
    })
    expect(patch.statusCode).toBe(404)
    const liste = await testApp.app.inject({
      method: 'GET',
      url: url('/sub-thematics'),
      cookies,
    })
    expect((liste.json() as Sub[]).map((s) => s.name)).not.toContain('Ailleurs')
  })
})
