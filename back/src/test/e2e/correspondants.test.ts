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

// Carnet des correspondants du service et leurs liens avec les dossiers.
describe('correspondants', () => {
  let testApp: TestApp
  let establishmentId: string
  let serviceA: string
  let serviceB: string
  let coordo: Cookies
  let secretariat: Cookies
  let patientId: string

  const inject = (
    cookies: Cookies,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    serviceId: string,
    path: string,
    payload?: unknown,
  ) =>
    testApp.app.inject({
      method,
      url: tenantUrl(establishmentId, serviceId, path),
      cookies,
      payload: payload as never,
    })

  beforeAll(async () => {
    await truncateAll()
    establishmentId = (await createEstablishment('E-CORR')).id
    serviceA = (await createService(establishmentId, 'S-A')).id
    serviceB = (await createService(establishmentId, 'S-B')).id
    await createUser({
      email: 'coordo@corr.fr',
      memberships: [
        {
          establishmentId,
          role: 'MEMBER',
          services: [
            { serviceId: serviceA, role: 'COORDINATEUR' },
            { serviceId: serviceB, role: 'COORDINATEUR' },
          ],
        },
      ],
    })
    await createUser({
      email: 'secretariat@corr.fr',
      memberships: [
        {
          establishmentId,
          role: 'MEMBER',
          services: [{ serviceId: serviceA, role: 'SECRETARIAT' }],
        },
      ],
    })
    testApp = await buildTestApp()
    coordo = await signIn(testApp.app, 'coordo@corr.fr')
    secretariat = await signIn(testApp.app, 'secretariat@corr.fr')
    const patient = await inject(coordo, 'POST', serviceA, '/patient', {
      firstName: 'Serge',
      lastName: 'Garcia',
    })
    patientId = patient.json().id
  })

  afterAll(async () => {
    await testApp.close()
    await testDb.$disconnect()
  })

  it('tient un carnet par service, archivable', async () => {
    const cree = await inject(coordo, 'POST', serviceA, '/correspondent', {
      name: 'Dr Paul Lagarde',
      specialty: 'Cardiologue',
      rpps: '10009876543',
      mssante: '',
    })
    expect(cree.statusCode).toBe(201)
    expect(cree.json()).toMatchObject({
      name: 'Dr Paul Lagarde',
      mssante: null,
      patientCount: 0,
    })
    const id = cree.json().id as string

    const ailleurs = await inject(coordo, 'GET', serviceB, '/correspondent')
    expect(ailleurs.json()).toEqual([])
    const modifAilleurs = await inject(
      coordo,
      'PATCH',
      serviceB,
      `/correspondent/${id}`,
      { name: 'x' },
    )
    expect(modifAilleurs.statusCode).toBe(404)

    const modif = await inject(
      coordo,
      'PATCH',
      serviceA,
      `/correspondent/${id}`,
      { phone: '05 56 24 00 00' },
    )
    expect(modif.json()).toMatchObject({
      phone: '05 56 24 00 00',
      specialty: 'Cardiologue',
    })

    const refus = await inject(
      secretariat,
      'POST',
      serviceA,
      '/correspondent',
      {
        name: 'Dr X',
      },
    )
    expect(refus.statusCode).toBe(403)

    await inject(coordo, 'PATCH', serviceA, `/correspondent/${id}`, {
      archived: true,
    })
    expect(
      (await inject(coordo, 'GET', serviceA, '/correspondent')).json(),
    ).toEqual([])
    const archives = await inject(
      coordo,
      'GET',
      serviceA,
      '/correspondent?archived=true',
    )
    expect(archives.json()).toHaveLength(1)
    await inject(coordo, 'PATCH', serviceA, `/correspondent/${id}`, {
      archived: false,
    })
  })

  it('lie des correspondants au dossier, un seul médecin traitant', async () => {
    const [lagarde] = (
      await inject(coordo, 'GET', serviceA, '/correspondent')
    ).json()
    const marty = (
      await inject(coordo, 'POST', serviceA, '/correspondent', {
        name: 'Dr Hélène Marty',
        specialty: 'Médecin généraliste',
      })
    ).json()
    const url = `/patient/${patientId}/correspondent`

    const l1 = await inject(coordo, 'POST', serviceA, url, {
      correspondentId: marty.id,
      role: 'Médecin traitant',
      isTreatingPhysician: true,
    })
    expect(l1.statusCode).toBe(201)
    const l2 = await inject(coordo, 'POST', serviceA, url, {
      correspondentId: lagarde.id,
      role: 'Adresseur',
    })
    expect(l2.json().correspondent.name).toBe('Dr Paul Lagarde')
    const doublon = await inject(coordo, 'POST', serviceA, url, {
      correspondentId: lagarde.id,
    })
    expect(doublon.statusCode).toBe(409)

    // Désigner Lagarde retire la marque à Marty.
    await inject(coordo, 'PATCH', serviceA, `${url}/${l2.json().id}`, {
      isTreatingPhysician: true,
    })
    const liste = (await inject(coordo, 'GET', serviceA, url)).json()
    expect(
      liste.map(
        (l: { correspondent: { name: string } }) => l.correspondent.name,
      ),
    ).toEqual(['Dr Paul Lagarde', 'Dr Hélène Marty'])
    expect(liste[0]).toMatchObject({
      isTreatingPhysician: true,
      role: 'Adresseur',
    })
    expect(liste[1].isTreatingPhysician).toBe(false)

    const patients = await inject(
      coordo,
      'GET',
      serviceA,
      `/correspondent/${lagarde.id}/patients`,
    )
    expect(patients.json()).toEqual([
      expect.objectContaining({ firstName: 'Serge', lastName: 'Garcia' }),
    ])
    const compte = (await inject(coordo, 'GET', serviceA, '/correspondent'))
      .json()
      .find((c: { id: string }) => c.id === lagarde.id)
    expect(compte.patientCount).toBe(1)

    const autreService = await inject(coordo, 'GET', serviceB, url)
    expect(autreService.json()).toEqual([])
    const lireSecretariat = await inject(secretariat, 'GET', serviceA, url)
    expect(lireSecretariat.statusCode).toBe(403)

    const retrait = await inject(
      coordo,
      'DELETE',
      serviceA,
      `${url}/${l1.json().id}`,
    )
    expect(retrait.statusCode).toBe(204)
    expect((await inject(coordo, 'GET', serviceA, url)).json()).toHaveLength(1)
  })
})
