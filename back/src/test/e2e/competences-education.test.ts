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

// MDS-46 : référentiel de compétences par service, suivi éducatif clinique du patient.
describe('compétences et suivi éducatif', () => {
  let testApp: TestApp
  let establishmentId: string
  let serviceA: string
  let serviceB: string
  let coordo: Cookies
  let secretariat: Cookies
  let patientId: string

  const inject = (
    cookies: Cookies,
    method: 'GET' | 'POST' | 'PATCH',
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
    establishmentId = (await createEstablishment('E-COMP')).id
    serviceA = (await createService(establishmentId, 'S-A')).id
    serviceB = (await createService(establishmentId, 'S-B')).id
    await createUser({
      email: 'coordo@comp.fr',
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
      email: 'secretariat@comp.fr',
      memberships: [
        {
          establishmentId,
          role: 'MEMBER',
          services: [{ serviceId: serviceA, role: 'SECRETARIAT' }],
        },
      ],
    })
    testApp = await buildTestApp()
    coordo = await signIn(testApp.app, 'coordo@comp.fr')
    secretariat = await signIn(testApp.app, 'secretariat@comp.fr')
    const patient = await inject(coordo, 'POST', serviceA, '/patient', {
      firstName: 'Paul',
      lastName: 'Test',
    })
    patientId = patient.json().id
  })

  afterAll(async () => {
    await testApp.close()
    await testDb.$disconnect()
  })

  it('crée, modifie et supprime une compétence, sans la montrer à un autre service', async () => {
    const created = await inject(coordo, 'POST', serviceA, '/competence', {
      label: 'Reconnaître les signes d alerte',
      dimension: 'auto_soins',
    })
    expect(created.statusCode).toBe(201)
    const id = created.json().id as string

    const renamed = await inject(
      coordo,
      'PATCH',
      serviceA,
      `/competence/${id}`,
      { dimension: 'adaptation' },
    )
    expect(renamed.json().dimension).toBe('adaptation')

    const autre = await inject(coordo, 'GET', serviceB, '/competence')
    expect(autre.json()).toEqual([])
    const ailleurs = await inject(
      coordo,
      'PATCH',
      serviceB,
      `/competence/${id}`,
      { label: 'x' },
    )
    expect(ailleurs.statusCode).toBe(404)

    await inject(coordo, 'PATCH', serviceA, `/competence/${id}`, {
      archived: true,
    })
    const actives = await inject(coordo, 'GET', serviceA, '/competence')
    expect(actives.json()).toEqual([])
  })

  it('le secrétariat ne gère pas le référentiel', async () => {
    const res = await inject(secretariat, 'POST', serviceA, '/competence', {
      label: 'x',
      dimension: 'auto_soins',
    })
    expect(res.statusCode).toBe(403)
  })

  it('le suivi éducatif est clinique : ni lu ni écrit sans le droit', async () => {
    const education = {
      evaluations: {
        c1: { entree: { niveau: 'non_acquis', date: '2026-12-01' } },
      },
      objectifs: [{ id: 'o1', texte: 'Marcher 30 minutes' }],
    }
    const ecrit = await inject(
      coordo,
      'PATCH',
      serviceA,
      `/patient/${patientId}/service-file`,
      { education },
    )
    expect(ecrit.statusCode).toBe(200)
    expect(ecrit.json().education.objectifs[0].statut).toBe('en_cours')

    const lu = await inject(
      secretariat,
      'GET',
      serviceA,
      `/patient/${patientId}/service-file`,
    )
    expect(lu.json().education).toBeUndefined()

    await inject(
      secretariat,
      'PATCH',
      serviceA,
      `/patient/${patientId}/service-file`,
      { education: { objectifs: [] } },
    )
    const apres = await inject(
      coordo,
      'GET',
      serviceA,
      `/patient/${patientId}/service-file`,
    )
    expect(apres.json().education.objectifs).toHaveLength(1)
  })

  it('le bilan est journalisé et sans contenu clinique pour le secrétariat', async () => {
    const coordoRes = await inject(
      coordo,
      'GET',
      serviceA,
      `/patient/${patientId}/bilan`,
    )
    expect(coordoRes.statusCode).toBe(200)
    expect(coordoRes.json().education.objectifs).toHaveLength(1)

    const secretariatRes = await inject(
      secretariat,
      'GET',
      serviceA,
      `/patient/${patientId}/bilan`,
    )
    expect(secretariatRes.statusCode).toBe(200)
    expect(secretariatRes.json().education).toBeUndefined()

    // La ligne s'écrit après la réponse (onResponse) : on lui laisse le temps.
    let lignes = 0
    for (let essai = 0; essai < 20 && lignes < 2; essai++) {
      await new Promise((r) => setTimeout(r, 50))
      lignes = await testDb.patientAccessLog.count({
        where: { patientId, action: 'bilan.exporte' },
      })
    }
    expect(lignes).toBe(2)
  })

  it('livre trois courriers types par service, sans les montrer ailleurs', async () => {
    const a = await inject(coordo, 'GET', serviceA, '/letter-template')
    expect(a.json()).toHaveLength(3)
    const id = a.json()[0].id as string
    const ailleurs = await inject(
      coordo,
      'PATCH',
      serviceB,
      `/letter-template/${id}`,
      { name: 'x' },
    )
    expect(ailleurs.statusCode).toBe(404)
    await inject(coordo, 'PATCH', serviceA, `/letter-template/${id}`, {
      archived: true,
    })
    const apres = await inject(coordo, 'GET', serviceA, '/letter-template')
    expect(apres.json()).toHaveLength(2)
  })

  it('range un courrier dans le dossier, réservé aux droits cliniques', async () => {
    const cree = await inject(
      coordo,
      'POST',
      serviceA,
      `/patient/${patientId}/letter`,
      {
        title: 'Synthèse',
        recipient: 'Dr Anne Martin',
        recipients: [
          { copie: false, nom: 'Dr Anne Martin', qualite: 'Médecin traitant' },
          { copie: true, nom: 'M. Paul Test', patient: true },
        ],
        content: 'Cher confrère',
      },
    )
    expect(cree.statusCode).toBe(201)
    expect(cree.json().title).toBe('Synthèse')
    expect(cree.json().recipients).toHaveLength(2)
    expect(cree.json().recipients[1]).toMatchObject({
      copie: true,
      patient: true,
    })

    const refus = await inject(
      secretariat,
      'GET',
      serviceA,
      `/patient/${patientId}/letter`,
    )
    expect(refus.statusCode).toBe(403)
    const liste = await inject(
      coordo,
      'GET',
      serviceA,
      `/patient/${patientId}/letter`,
    )
    expect(liste.json()).toHaveLength(1)
    const autre = await inject(
      coordo,
      'GET',
      serviceB,
      `/patient/${patientId}/letter`,
    )
    expect(autre.json()).toEqual([])
  })
})
