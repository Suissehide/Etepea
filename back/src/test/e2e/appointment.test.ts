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

type Cookies = { access_token: string }

// Défaut préexistant : `AppointmentRepository.create` passait `serviceId` dans la création
// imbriquée `appointmentPatients: { create: [...] }`, où Prisma l'interdit — `serviceId` fait
// partie de la clé étrangère composite de la relation `appointment`, donc implicite dès qu'on
// crée sous elle. Conséquence : tout rendez-vous pris avec au moins un patient rendait 500, et
// toute inscription en parcours qui en découle ne créait aucun rendez-vous (l'échec était avalé
// par un `catch {}` muet dans `patient.domain.ts`, `enrollOnPathway`, qui rendait un 200 avec
// `success: false`). Origine : commit `dacff75`, 2026-09-22 — mais c'est la fonction quotidienne
// de l'application, et rien ne la voyait avant ce fichier.
describe('rendez-vous avec un patient', () => {
  let testApp: TestApp
  let establishmentId: string
  let serviceId: string
  let cookies: Cookies

  const post = (url: string, payload: unknown) =>
    testApp.app.inject({
      method: 'POST',
      url: tenantUrl(establishmentId, serviceId, url),
      cookies,
      payload: payload as never,
    })

  beforeAll(async () => {
    await truncateAll()
    const establishment = await createEstablishment('E-RDV')
    establishmentId = establishment.id
    const service = await createService(establishmentId, 'S-RDV')
    serviceId = service.id

    await createUser({
      email: 'coordinateur@appointment.fr',
      memberships: [
        {
          establishmentId,
          role: 'MEMBER',
          services: [{ serviceId, role: 'COORDINATEUR' }],
        },
      ],
    })

    testApp = await buildTestApp()
    cookies = await signIn(testApp.app, 'coordinateur@appointment.fr')
  })

  afterAll(async () => {
    await testApp.close()
    await testDb.$disconnect()
  })

  it('POST /appointment avec un patientID cree le rendez-vous, pas un 500', async () => {
    const patientCreated = await post('/patient', {
      firstName: 'Jean',
      lastName: 'Rendezvous',
    })
    expect(patientCreated.statusCode).toBe(201)
    const patientId = patientCreated.json().id as string

    const slot = await testDb.slot.create({
      data: {
        startDate: new Date('2026-04-01T09:00:00Z'),
        endDate: new Date('2026-04-01T10:00:00Z'),
        serviceId,
        establishmentId,
        isIndividual: true,
        color: '#fff',
      },
    })

    const appointmentRes = await post('/appointment', {
      startDate: '2026-04-01T09:00:00.000Z',
      endDate: '2026-04-01T09:30:00.000Z',
      slotID: slot.id,
      type: 'telephonic',
      patientIDs: [patientId],
    })

    expect(appointmentRes.statusCode).toBe(201)
    const body = appointmentRes.json() as {
      id: string
      type: string | null
      appointmentPatients: { patientId?: string; patient?: { id: string } }[]
    }
    expect(body.appointmentPatients).toHaveLength(1)
    expect(body.type).toBe('telephonic')

    const appointmentPatients = await testDb.appointmentPatient.findMany({
      where: { appointmentId: body.id },
    })
    expect(appointmentPatients).toHaveLength(1)
    // `?.` plutot que `!` : la longueur vient d'etre affirmee, donc un `undefined` ici ferait
    // echouer l'assertion exactement comme le ferait une assertion non-nulle.
    expect(appointmentPatients[0]?.patientId).toBe(patientId)

    await testDb.patient.delete({ where: { id: patientId } })
  })

  it('une inscription dans un vrai parcours produit reellement un rendez-vous', async () => {
    const pathwayTemplate = await testDb.pathwayTemplate.create({
      data: {
        name: 'Parcours RDV',
        color: '#fff',
        mainTag: 'TAG-RDV',
        secondaryTags: [],
        serviceId,
        establishmentId,
      },
    })
    const pathway = await testDb.pathway.create({
      data: {
        startDate: new Date('2026-04-02'),
        templateID: pathwayTemplate.id,
        serviceId,
        establishmentId,
      },
    })
    const slot = await testDb.slot.create({
      data: {
        startDate: new Date('2026-04-02T09:00:00Z'),
        endDate: new Date('2026-04-02T10:00:00Z'),
        serviceId,
        establishmentId,
        isIndividual: true,
        color: '#fff',
        pathwayID: pathway.id,
      },
    })

    const enrollRes = await post('/patient/enroll', {
      patientData: { firstName: 'Marie', lastName: 'Parcours' },
      startDate: '2026-04-02T00:00:00.000Z',
      pathways: [{ tag: 'TAG-RDV', timeOfDay: 'ALL_DAY', type: 'hospital' }],
    })

    expect(enrollRes.statusCode).toBe(201)
    const result = enrollRes.json() as {
      patient: { id: string }
      enrollments: { appointments: { success: boolean; error?: string }[] }[]
      failedEnrollments: unknown[]
    }
    const patientId = result.patient.id

    // La preuve qui manquait : pas seulement un `success: true` dans la reponse HTTP (que le
    // catch muet aurait pu laisser passer par ailleurs), mais un vrai rendez-vous en base,
    // rattache au bon creneau et au bon patient.
    expect(result.failedEnrollments).toHaveLength(0)
    expect(result.enrollments).toHaveLength(1)
    // `?.` plutot que `!` : les deux longueurs viennent d'etre affirmees, donc un `undefined`
    // ici ferait echouer l'assertion exactement comme le ferait une assertion non-nulle.
    expect(result.enrollments[0]?.appointments).toHaveLength(1)
    expect(result.enrollments[0]?.appointments[0]?.success).toBe(true)
    expect(result.enrollments[0]?.appointments[0]?.error).toBeUndefined()

    const appointment = await testDb.appointment.findFirst({
      where: { slotID: slot.id },
    })
    expect(appointment?.type).toBe('hospital')

    const appointmentPatients = await testDb.appointmentPatient.findMany({
      where: { appointmentId: appointment?.id },
    })
    expect(appointmentPatients).toHaveLength(1)
    // `?.` plutot que `!` : la longueur vient d'etre affirmee, donc un `undefined` ici ferait
    // echouer l'assertion exactement comme le ferait une assertion non-nulle.
    expect(appointmentPatients[0]?.patientId).toBe(patientId)

    await testDb.patient.delete({ where: { id: patientId } })
  })

  // task-5-re-review-2.md, I1 : `AppointmentRepository.create` cree l'Appointment PUIS ses
  // AppointmentPatient par des creations de premier niveau distinctes (voir le commentaire de
  // la methode), enveloppees dans un `$transaction` pour rester atomiques. Retirer entierement
  // ce `$transaction` laisse passer les quatre portes (build, lint, unitaires, e2e existant) —
  // le faux client de `repository-scope.test.ts` implemente `$transaction(fn)` par `fn(prisma)`,
  // donc il ne peut structurellement pas distinguer les deux. Seul un vrai Postgres le peut :
  // sans transaction, la premiere ecriture (l'Appointment) survit a l'echec de la seconde (le
  // patient n'existe pas) et reste orpheline sur le creneau, l'occupant sans aucun participant.
  it('reste atomique : un participant introuvable ne laisse aucun rendez-vous orphelin sur le creneau', async () => {
    const slot = await testDb.slot.create({
      data: {
        startDate: new Date('2026-04-03T09:00:00Z'),
        endDate: new Date('2026-04-03T10:00:00Z'),
        serviceId,
        establishmentId,
        isIndividual: true,
        color: '#fff',
      },
    })

    // Un identifiant de la bonne forme (cuid, valide par le schema Zod) mais introuvable en
    // base : on cree un patient puis on le supprime, sans dependre du format interne d'un cuid.
    const ghostPatient = await testDb.patient.create({
      data: {
        firstName: 'Fantome',
        lastName: 'Absent',
        establishmentId,
        createDate: new Date('2026-04-03T00:00:00Z'),
      },
    })
    await testDb.patient.delete({ where: { id: ghostPatient.id } })

    const appointmentRes = await post('/appointment', {
      startDate: '2026-04-03T09:00:00.000Z',
      endDate: '2026-04-03T09:30:00.000Z',
      slotID: slot.id,
      patientIDs: [ghostPatient.id],
    })

    expect(appointmentRes.statusCode).toBe(409)

    const orphans = await testDb.appointment.findMany({
      where: { slotID: slot.id },
    })
    expect(orphans).toHaveLength(0)
  })

  it('liste les convocations a envoyer des rendez-vous a venir, le plus proche d abord', async () => {
    const patient = await post('/patient', {
      firstName: 'Lou',
      lastName: 'Convoc',
      birthDate: '1980-05-04T00:00:00.000Z',
    })
    const patientId = patient.json().id as string
    const thematic = await testDb.thematic.create({
      data: { name: 'Nutrition', serviceId, establishmentId },
    })
    const rdv = async (start: string, convocationSent: boolean) => {
      const slot = await testDb.slot.create({
        data: {
          startDate: new Date(start),
          endDate: new Date(new Date(start).getTime() + 3_600_000),
          serviceId,
          establishmentId,
          isIndividual: true,
          color: '#fff',
          thematicId: thematic.id,
        },
      })
      const res = await post('/appointment', {
        startDate: start,
        endDate: new Date(new Date(start).getTime() + 1_800_000).toISOString(),
        slotID: slot.id,
        type: 'ambulatory',
        patientIDs: [patientId],
        convocationSent,
      })
      expect(res.statusCode).toBe(201)
      return res.json().id as string
    }
    // Heure murale de Paris ecrite en UTC, decalee de `minutes`.
    const murale = (minutes: number) => {
      const now = new Date()
        .toLocaleString('sv-SE', { timeZone: 'Europe/Paris' })
        .replace(' ', 'T')
      return new Date(
        new Date(`${now}Z`).getTime() + minutes * 60_000,
      ).toISOString()
    }
    const loin = await rdv(futur(10), false)
    const proche = await rdv(futur(2), false)
    const tresProche = await rdv(murale(30), false)
    await rdv(murale(-30), false)
    await rdv(futur(5), true)
    await rdv(futur(-3), false)

    const list = async () => {
      const res = await testApp.app.inject({
        method: 'GET',
        url: tenantUrl(
          establishmentId,
          serviceId,
          '/appointment/convocations-a-envoyer',
        ),
        cookies,
      })
      expect(res.statusCode).toBe(200)
      return res.json() as {
        id: string
        patient: { lastName: string; birthDate: string }
        appointment: {
          id: string
          type: string
          slot: { thematic: { name: string } }
        }
      }[]
    }
    const avant = await list()
    expect(avant.map((c) => c.appointment.id)).toEqual([
      tresProche,
      proche,
      loin,
    ])
    expect(avant[1]?.patient.lastName).toBe('Convoc')
    expect(avant[1]?.appointment.slot.thematic.name).toBe('Nutrition')

    const coche = await testApp.app.inject({
      method: 'PATCH',
      url: tenantUrl(
        establishmentId,
        serviceId,
        `/appointment/${proche}/patients/${avant[1]?.id}/convocation`,
      ),
      cookies,
      payload: { convocationSent: true },
    })
    expect(coche.statusCode).toBe(204)
    expect((await list()).map((c) => c.appointment.id)).toEqual([
      tresProche,
      loin,
    ])

    await testDb.patient.delete({ where: { id: patientId } })
  })
})
