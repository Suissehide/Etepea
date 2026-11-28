import { buildTestApp, type TestApp } from './setup/app'
import { futur } from './setup/dates'
import { testDb, truncateAll } from './setup/db'
import {
  createEstablishment,
  createService,
  createUser,
  signIn,
  tenantUrl,
} from './setup/fixtures'

describe('PATCH /slot/:id, date et duree', () => {
  let t: TestApp
  let E: string
  let A: string
  let cookies: { access_token: string }

  beforeAll(async () => {
    t = await buildTestApp()
    await truncateAll()
    E = (await createEstablishment('E-DEPLACEMENT')).id
    A = (await createService(E, 'S-DEPLACEMENT')).id
    await createUser({
      email: 'coord@d.fr',
      memberships: [
        {
          establishmentId: E,
          services: [{ serviceId: A, role: 'COORDINATEUR' }],
        },
      ],
    })
    cookies = await signIn(t.app, 'coord@d.fr')
  })

  afterAll(async () => {
    await t.close()
    await testDb.$disconnect()
  })

  it('les rendez-vous suivent le creneau deplace a une autre date', async () => {
    const template = await testDb.slotTemplate.create({
      data: {
        startTime: new Date(futur(10, '09:00')),
        endTime: new Date(futur(10, '10:00')),
        offsetDays: 0,
        isIndividual: true,
        capacity: 1,
        color: '#fff',
        establishmentId: E,
        serviceId: A,
      },
    })
    const slot = await testDb.slot.create({
      data: {
        startDate: new Date(futur(10, '09:00')),
        endDate: new Date(futur(10, '10:00')),
        establishmentId: E,
        serviceId: A,
        slotTemplateID: template.id,
      },
    })
    const rdv = await testDb.appointment.create({
      data: {
        startDate: new Date(futur(10, '09:30')),
        endDate: new Date(futur(10, '09:45')),
        establishmentId: E,
        serviceId: A,
        slotID: slot.id,
      },
    })

    const res = await t.app.inject({
      method: 'PATCH',
      url: tenantUrl(E, A, `/slot/${slot.id}`),
      cookies,
      payload: {
        startDate: futur(12, '14:00'),
        endDate: futur(12, '16:00'),
        slotTemplate: {
          id: template.id,
          startTime: futur(12, '14:00'),
          endTime: futur(12, '16:00'),
        },
      },
    })

    expect(res.statusCode).toBe(200)
    expect(res.json().endDate).toBe(futur(12, '16:00'))
    const moved = await testDb.appointment.findUniqueOrThrow({
      where: { id: rdv.id },
    })
    expect(moved.startDate.toISOString()).toBe(futur(12, '14:30'))
    expect(moved.endDate.toISOString()).toBe(futur(12, '14:45'))
  })
})
