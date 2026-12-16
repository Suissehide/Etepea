import { buildTestApp, type TestApp } from './setup/app'
import { testDb, truncateAll } from './setup/db'
import {
  createDateCategories,
  createEstablishment,
  createService,
  createUser,
  signIn,
  tenantUrl,
} from './setup/fixtures'

type Cookies = { access_token: string }

// Un champ de fiche obligatoire : réglé depuis Réglages › Fiche patient, il ne se vide plus.
describe('champ de fiche obligatoire', () => {
  let testApp: TestApp
  let establishmentId: string
  let serviceId: string
  let patientId: string
  let entryId: string
  let cookies: Cookies

  const inject = (method: 'PATCH' | 'POST', url: string, payload: unknown) =>
    testApp.app.inject({
      method,
      url: tenantUrl(establishmentId, serviceId, url),
      cookies,
      payload: payload as never,
    })

  beforeAll(async () => {
    await truncateAll()
    const establishment = await createEstablishment('E-OBLIG')
    establishmentId = establishment.id
    const service = await createService(establishmentId, 'S-OBLIG')
    serviceId = service.id
    ;({ entryId } = await createDateCategories(establishmentId, serviceId))
    await createUser({
      email: 'coordinateur@oblig.fr',
      memberships: [
        {
          establishmentId,
          role: 'MEMBER',
          services: [{ serviceId, role: 'COORDINATEUR' }],
        },
      ],
    })
    const patient = await testDb.patient.create({
      data: {
        establishmentId,
        firstName: 'Jean',
        lastName: 'Patient',
        createDate: new Date('2026-01-01T00:00:00Z'),
      },
    })
    patientId = patient.id
    await testDb.patientServiceFile.create({
      data: {
        establishmentId,
        serviceId,
        patientId,
        data: { goal: 'objectif' },
      },
    })
    testApp = await buildTestApp()
    cookies = await signIn(testApp.app, 'coordinateur@oblig.fr')
  })

  afterAll(async () => {
    await testApp.close()
    await testDb.$disconnect()
  })

  it('se crée et se règle obligatoire, et le dit dans la réponse', async () => {
    const created = await inject('POST', '/service-fields', {
      label: 'Objectif',
      type: 'text',
      categoryId: entryId,
    })
    expect(created.statusCode).toBe(201)
    expect(created.json().required).toBe(false)

    const updated = await inject(
      'PATCH',
      `/service-fields/${created.json().id}`,
      { required: true },
    )
    expect(updated.statusCode).toBe(200)
    expect(updated.json().required).toBe(true)
  })

  it('refuse de vider un champ obligatoire, accepte une valeur', async () => {
    await testDb.serviceFieldDefinition.create({
      data: {
        establishmentId,
        serviceId,
        key: 'goal',
        label: 'But',
        type: 'text',
        categoryId: entryId,
        order: 1,
        required: true,
      },
    })

    const vide = await inject('PATCH', `/patient/${patientId}/service-file`, {
      data: { goal: '' },
    })
    expect(vide.statusCode).toBe(400)

    const rempli = await inject('PATCH', `/patient/${patientId}/service-file`, {
      data: { goal: 'nouvel objectif' },
    })
    expect(rempli.statusCode).toBe(200)
  })

  it('accepte une question de diagnostic obligatoire dans un modèle', async () => {
    const res = await inject('POST', '/diagnostic-template', {
      name: 'Modèle',
      sections: [
        {
          id: 's1',
          label: 'Section',
          group: '',
          questions: [
            { id: 'q1', label: 'Question', type: 'short_text', required: true },
          ],
        },
      ],
    })
    expect(res.statusCode).toBe(201)
    expect(res.json().sections[0].questions[0].required).toBe(true)
  })
})
