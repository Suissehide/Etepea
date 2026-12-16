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

describe('programmes types : bibliotheque, export et import (MDS-45)', () => {
  let t: TestApp
  let E: string
  let S: string
  let S2: string
  let coord: Cookies
  let planner: Cookies

  beforeAll(async () => {
    await truncateAll()
    E = (await createEstablishment('E-PROG')).id
    S = (await createService(E, 'S-PROG')).id
    S2 = (await createService(E, 'S-PROG-2')).id
    const role = await testDb.serviceRoleDef.create({
      data: {
        establishmentId: E,
        serviceId: S,
        name: 'Parcours seulement',
        permissions: ['planning:read', 'pathway-templates:write'],
      },
    })
    await createUser({
      email: 'coord@prog.fr',
      memberships: [
        {
          establishmentId: E,
          services: [
            { serviceId: S, role: 'COORDINATEUR' },
            { serviceId: S2, role: 'COORDINATEUR' },
          ],
        },
      ],
    })
    await createUser({
      email: 'planner@prog.fr',
      memberships: [
        {
          establishmentId: E,
          services: [{ serviceId: S, role: 'INTERVENANT', roleId: role.id }],
        },
      ],
    })
    t = await buildTestApp()
    coord = await signIn(t.app, 'coord@prog.fr')
    planner = await signIn(t.app, 'planner@prog.fr')
  })

  afterAll(async () => {
    await t.close()
    await testDb.$disconnect()
  })

  const call = (
    cookies: Cookies,
    method: 'GET' | 'POST',
    path: string,
    body?: object,
    service = S,
  ) =>
    t.app.inject({
      method,
      url: tenantUrl(E, service, path),
      cookies,
      payload: body as never,
    })

  it('la bibliotheque propose les cinq programmes', async () => {
    const res = await call(coord, 'GET', '/pathway-template/library')
    expect(res.statusCode).toBe(200)
    expect(res.json().map((p: { id: string }) => p.id)).toEqual([
      'readaptation-cardiaque',
      'rehabilitation-respiratoire',
      'obesite',
      'locomoteur',
      'avc',
    ])
  })

  it('sans thematics:write, importer est refuse', async () => {
    const res = await call(
      planner,
      'POST',
      '/pathway-template/library/obesite/import',
    )
    expect(res.statusCode).toBe(403)
  })

  it('importe un modele en brouillon, sans doubler les thematiques au second import', async () => {
    const first = await call(
      coord,
      'POST',
      '/pathway-template/library/rehabilitation-respiratoire/import',
    )
    expect(first.statusCode).toBe(201)
    const [parcours] = first.json()
    expect(parcours.draft).toBe(true)
    expect(parcours.slotTemplates.length).toBeGreaterThan(30)
    expect(
      parcours.slotTemplates.every((st: { soignants: unknown[] }) =>
        Array.isArray(st.soignants),
      ),
    ).toBe(true)

    const thematiques = await testDb.thematic.count({ where: { serviceId: S } })
    const competences = await testDb.competence.count({
      where: { serviceId: S },
    })
    expect(thematiques).toBeGreaterThan(5)
    expect(competences).toBe(5)

    await call(
      coord,
      'POST',
      '/pathway-template/library/rehabilitation-respiratoire/import',
    )
    expect(await testDb.thematic.count({ where: { serviceId: S } })).toBe(
      thematiques,
    )
    expect(await testDb.competence.count({ where: { serviceId: S } })).toBe(
      competences,
    )
  })

  it('un parcours exporte se reimporte a l identique dans un autre service', async () => {
    const [parcours] = (
      await call(coord, 'POST', '/pathway-template/library/avc/import')
    ).json()
    const exported = await call(
      coord,
      'GET',
      `/pathway-template/${parcours.id}/export`,
    )
    expect(exported.statusCode).toBe(200)
    const programme = exported.json()
    expect(JSON.stringify(programme)).not.toContain(S)

    const imported = await call(
      coord,
      'POST',
      '/pathway-template/import',
      programme,
      S2,
    )
    expect(imported.statusCode).toBe(201)
    const reexported = await call(
      coord,
      'GET',
      `/pathway-template/${imported.json()[0].id}/export`,
      undefined,
      S2,
    )
    expect(reexported.json().parcours).toEqual(programme.parcours)
    expect(reexported.json().competences).toEqual(programme.competences)
  })

  it('refuse un fichier qui n est pas un programme Etepea', async () => {
    const res = await call(coord, 'POST', '/pathway-template/import', {
      format: 'autre',
    })
    expect(res.statusCode).toBe(400)
  })
})
