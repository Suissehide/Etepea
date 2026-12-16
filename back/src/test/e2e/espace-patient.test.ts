import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'

import type { Mail } from '../../main/types/infra/mail/mailer.interface'
import { buildTestApp, type TestApp } from './setup/app'
import { futur } from './setup/dates'
import { testDb, truncateAll } from './setup/db'
import {
  createEstablishment,
  createService,
  createUser,
  roleIdOf,
  signIn,
  tenantUrl,
} from './setup/fixtures'

dayjs.extend(utc)
dayjs.extend(timezone)

type Cookies = Record<string, string>

describe('espace patient', () => {
  let t: TestApp
  let sent: { kind: string; mail: Mail }[]
  let estId: string
  let serviceId: string
  let coordinateur: Cookies
  let lecture: Cookies
  let patientA: string
  let patientB: string
  let apA: string
  let apB: string
  let apInterne: string

  const portal = (path: string) =>
    tenantUrl(estId, serviceId, `/patient-portal${path}`)

  const lastMail = (kind: string): Mail => {
    const found = [...sent].reverse().find((s) => s.kind === kind)
    if (!found) {
      throw new Error(`aucun e-mail ${kind}`)
    }
    return found.mail
  }
  const tokenOf = (mail: Mail) => {
    const match = /\/i#([\w-]+)/.exec(mail.text)
    if (!match?.[1]) {
      throw new Error('aucun lien')
    }
    return match[1]
  }
  const codeOf = (mail: Mail) => /(\d{6})/.exec(mail.subject)?.[1] ?? ''

  const cookiesOf = (res: {
    cookies: { name: string; value: string }[]
  }): Cookies => Object.fromEntries(res.cookies.map((c) => [c.name, c.value]))

  // Une session par patient pour tout le fichier : la saisie du code est limitée à 10 par minute.
  const sessions = new Map<string, Cookies>()
  const connecter = async (patientId: string): Promise<Cookies> => {
    const deja = sessions.get(patientId)
    if (deja) {
      return deja
    }
    const invite = await t.app.inject({
      method: 'POST',
      url: portal(`/${patientId}/invite`),
      cookies: coordinateur,
      payload: {},
    })
    expect(invite.statusCode).toBe(200)
    const token = tokenOf(lastMail('patient-invitation'))
    const start = await t.app.inject({
      method: 'POST',
      url: '/patient/auth/link',
      payload: { token },
    })
    expect(start.statusCode).toBe(200)
    const code = codeOf(lastMail('patient-code'))
    const res = await t.app.inject({
      method: 'POST',
      url: '/patient/auth/code',
      payload: { token, code },
    })
    expect(res.statusCode).toBe(200)
    const cookies = cookiesOf(res)
    await t.app.inject({
      method: 'POST',
      url: '/patient/me/terms',
      cookies,
      payload: { version: 'v1' },
    })
    sessions.set(patientId, cookies)
    return cookies
  }

  beforeAll(async () => {
    t = await buildTestApp()
    jest.spyOn(t.instances.mailer, 'send').mockImplementation((kind, mail) => {
      sent.push({ kind, mail })
    })
    await truncateAll()
    const est = await createEstablishment()
    estId = est.id
    const service = await createService(est.id, 'Cardio')
    serviceId = service.id
    const coordRole = await roleIdOf(serviceId, 'COORDINATEUR')
    await testDb.serviceRoleDef.update({
      where: { id: coordRole },
      data: { permissions: { push: 'patient-portal:manage' } },
    })
    for (const [email, role] of [
      ['coord@test.fr', 'COORDINATEUR'],
      ['lecture@test.fr', 'LECTURE'],
    ] as const) {
      await createUser({
        email,
        memberships: [
          { establishmentId: est.id, services: [{ serviceId, role }] },
        ],
      })
    }
    coordinateur = await signIn(t.app, 'coord@test.fr')
    lecture = await signIn(t.app, 'lecture@test.fr')

    const patient = async (firstName: string, email: string) => {
      const p = await testDb.patient.create({
        data: {
          establishmentId: est.id,
          firstName,
          lastName: 'Durand',
          email,
          createDate: new Date(),
        },
      })
      await testDb.patientServiceFile.create({
        data: { patientId: p.id, serviceId, establishmentId: est.id },
      })
      return p.id
    }
    patientA = await patient('Michel', 'michel@test.fr')
    patientB = await patient('Claire', 'claire@test.fr')

    const thematique = await testDb.thematic.create({
      data: { establishmentId: est.id, serviceId, name: 'Activité physique' },
    })
    const interne = await testDb.thematic.create({
      data: {
        establishmentId: est.id,
        serviceId,
        name: 'Staff',
        internal: true,
      },
    })
    const seance = async (thematicId: string, jours: number) => {
      const slot = await testDb.slot.create({
        data: {
          establishmentId: est.id,
          serviceId,
          startDate: futur(jours, '10:00'),
          endDate: futur(jours, '11:15'),
          isIndividual: false,
          color: '#000000',
          thematicId,
        },
      })
      return testDb.appointment.create({
        data: {
          establishmentId: est.id,
          serviceId,
          slotID: slot.id,
          startDate: futur(jours, '10:00'),
          endDate: futur(jours, '11:15'),
        },
      })
    }
    const atelier = await seance(thematique.id, 5)
    const inscrire = async (appointmentId: string, patientId: string) =>
      (
        await testDb.appointmentPatient.create({
          data: {
            establishmentId: est.id,
            serviceId,
            appointmentId,
            patientId,
            transmissionNotes: 'note interne',
          },
        })
      ).id
    // A et B dans le même atelier.
    apA = await inscrire(atelier.id, patientA)
    apB = await inscrire(atelier.id, patientB)
    apInterne = await inscrire((await seance(interne.id, 6)).id, patientA)
  })

  beforeEach(() => {
    sent = []
  })

  afterAll(async () => {
    await t.close()
    await testDb.$disconnect()
  })

  it('refuse l invitation sans le droit dedie', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: portal(`/${patientA}/invite`),
      cookies: lecture,
      payload: {},
    })
    expect(res.statusCode).toBeGreaterThanOrEqual(403)
    expect(sent).toHaveLength(0)
  })

  it('envoie une invitation neutre, sans service ni etablissement', async () => {
    await t.app.inject({
      method: 'POST',
      url: portal(`/${patientA}/invite`),
      cookies: coordinateur,
      payload: {},
    })
    const mail = lastMail('patient-invitation')
    expect(mail.to).toBe('michel@test.fr')
    expect(mail.text).not.toMatch(/Cardio|Etab/)
    const status = await t.app.inject({
      method: 'GET',
      url: portal(`/${patientA}`),
      cookies: lecture,
    })
    expect(status.json().account.invitationPending).toBe(true)
  })

  it('refuse un mauvais code et bloque apres cinq essais', async () => {
    await t.app.inject({
      method: 'POST',
      url: portal(`/${patientB}/invite`),
      cookies: coordinateur,
      payload: {},
    })
    const token = tokenOf(lastMail('patient-invitation'))
    await t.app.inject({
      method: 'POST',
      url: '/patient/auth/link',
      payload: { token },
    })
    const bon = codeOf(lastMail('patient-code'))
    const faux = bon === '000000' ? '111111' : '000000'
    for (let i = 0; i < 5; i++) {
      const res = await t.app.inject({
        method: 'POST',
        url: '/patient/auth/code',
        payload: { token, code: faux },
      })
      expect(res.statusCode).toBe(401)
    }
    const apres = await t.app.inject({
      method: 'POST',
      url: '/patient/auth/code',
      payload: { token, code: bon },
    })
    expect(apres.statusCode).toBe(401)
  })

  it('exige l accord sur les conditions avant les donnees', async () => {
    await t.app.inject({
      method: 'POST',
      url: portal(`/${patientA}/invite`),
      cookies: coordinateur,
      payload: {},
    })
    const token = tokenOf(lastMail('patient-invitation'))
    await t.app.inject({
      method: 'POST',
      url: '/patient/auth/link',
      payload: { token },
    })
    const res = await t.app.inject({
      method: 'POST',
      url: '/patient/auth/code',
      payload: { token, code: codeOf(lastMail('patient-code')) },
    })
    const cookies = cookiesOf(res)
    expect(Object.keys(cookies).sort()).toEqual([
      'patient_access_token',
      'patient_refresh_token',
    ])
    const avant = await t.app.inject({
      method: 'GET',
      url: '/patient/appointments',
      cookies,
    })
    expect(avant.statusCode).toBe(403)
  })

  it('ne rend que les seances du patient, sans note ni seance interne', async () => {
    const a = await connecter(patientA)
    const res = await t.app.inject({
      method: 'GET',
      url: '/patient/appointments',
      cookies: a,
    })
    expect(res.statusCode).toBe(200)
    const list = res.json()
    expect(list.map((x: { id: string }) => x.id)).toEqual([apA])
    expect(list[0].title).toBe('Activité physique')
    expect(res.body).not.toContain('note interne')
    expect(res.body).not.toContain(apB)
    expect(res.body).not.toContain(apInterne)
  })

  it('rend le parcours : présences, objectifs sans niveaux ni objectif abandonné', async () => {
    const passee = await testDb.appointment.findFirstOrThrow({
      where: {
        id: (
          await testDb.appointmentPatient.findUniqueOrThrow({
            where: { id: apA },
          })
        ).appointmentId,
      },
      select: { slotID: true },
    })
    const slot = await testDb.slot.findUniqueOrThrow({
      where: { id: passee.slotID },
    })
    const vieille = await testDb.appointment.create({
      data: {
        establishmentId: estId,
        serviceId,
        slotID: slot.id,
        startDate: futur(-3, '10:00'),
        endDate: futur(-3, '11:15'),
      },
    })
    await testDb.appointmentPatient.create({
      data: {
        establishmentId: estId,
        serviceId,
        appointmentId: vieille.id,
        patientId: patientA,
        status: 'yes',
      },
    })
    await testDb.patientServiceFile.update({
      where: { patientId_serviceId: { patientId: patientA, serviceId } },
      data: {
        education: {
          evaluations: {
            c1: { fin: { niveau: 'acquis', date: '2026-12-01' } },
          },
          objectifs: [
            {
              id: 'o1',
              texte: 'Marcher 30 minutes',
              statut: 'en_cours',
              priorite: 'haute',
            },
            {
              id: 'o2',
              texte: 'Objectif retiré',
              statut: 'abandonne',
              priorite: 'basse',
            },
          ],
        },
      },
    })
    const res = await t.app.inject({
      method: 'GET',
      url: '/patient/parcours',
      cookies: await connecter(patientA),
    })
    expect(res.statusCode).toBe(200)
    const [p] = res.json()
    expect(p.serviceName).toBe('Cardio')
    expect(p.seances.map((s: { etat: string }) => s.etat)).toEqual([
      'faite',
      'a_venir',
    ])
    expect(p.objectifs).toEqual([
      { texte: 'Marcher 30 minutes', statut: 'en_cours', echeance: null },
    ])
    expect(res.body).not.toContain('acquis')
    expect(res.body).not.toContain('Staff')
  })

  it('rend au patient connecte son adresse entiere', async () => {
    const a = await connecter(patientA)
    const me = await t.app.inject({
      method: 'GET',
      url: '/patient/me',
      cookies: a,
    })
    expect(me.statusCode).toBe(200)
    expect(me.json().email).toBe('michel@test.fr')
    expect(me.json()).not.toHaveProperty('maskedEmail')
  })

  it('cloisonne les sessions patient et soignant dans les deux sens', async () => {
    const a = await connecter(patientA)
    const soignantAvecJetonPatient = await t.app.inject({
      method: 'GET',
      url: '/me',
      cookies: { access_token: a.patient_access_token as string },
    })
    expect(soignantAvecJetonPatient.statusCode).toBe(401)
    const patientAvecJetonSoignant = await t.app.inject({
      method: 'GET',
      url: '/patient/me',
      cookies: {
        patient_access_token: coordinateur.access_token as string,
      },
    })
    expect(patientAvecJetonSoignant.statusCode).toBe(401)
    const tenantAvecPatient = await t.app.inject({
      method: 'GET',
      url: portal(`/${patientA}`),
      cookies: a,
    })
    expect(tenantAvecPatient.statusCode).toBe(401)
  })

  it('regle l espace patient : couleur, logo du service, personnes prevenues', async () => {
    const coordRole = await roleIdOf(serviceId, 'COORDINATEUR')
    const reglages = {
      phone: '05 57 65 65 65',
      hours: 'lun–ven, 9 h–17 h',
      absenceDelayHours: 24,
      color: 'violet',
      logoId: null,
      absenceNotify: ['SESSION', coordRole, 'role-inconnu'],
    }
    const refuse = await t.app.inject({
      method: 'PUT',
      url: tenantUrl(estId, serviceId, '/patient-portal-settings'),
      cookies: lecture,
      payload: reglages,
    })
    expect(refuse.statusCode).toBe(403)
    const couleurInconnue = await t.app.inject({
      method: 'PUT',
      url: tenantUrl(estId, serviceId, '/patient-portal-settings'),
      cookies: coordinateur,
      payload: { ...reglages, color: 'fluo' },
    })
    expect(couleurInconnue.statusCode).toBe(400)
    const imageEtrangere = await t.app.inject({
      method: 'PUT',
      url: tenantUrl(estId, serviceId, '/patient-portal-settings'),
      cookies: coordinateur,
      payload: { ...reglages, logoId: 'clzzzzzzzzzzzzzzzzzzzzzzz' },
    })
    expect(imageEtrangere.statusCode).toBe(400)

    const image = await testDb.pdfAsset.create({
      data: {
        establishmentId: estId,
        serviceId,
        fileName: 'logo.png',
        mimeType: 'image/png',
        bytes: Buffer.from('png'),
      },
    })
    const res = await t.app.inject({
      method: 'PUT',
      url: tenantUrl(estId, serviceId, '/patient-portal-settings'),
      cookies: coordinateur,
      payload: { ...reglages, logoId: image.id },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({
      color: 'violet',
      logoId: image.id,
      absenceNotify: ['SESSION', coordRole],
      stats: { invites: expect.any(Number), ouverts: expect.any(Number) },
    })

    const a = await connecter(patientA)
    const me = await t.app.inject({
      method: 'GET',
      url: '/patient/me',
      cookies: a,
    })
    expect(me.json().services[0]).toMatchObject({
      color: 'violet',
      logoId: image.id,
    })
    const logo = await t.app.inject({
      method: 'GET',
      url: `/patient/services/${serviceId}/logo`,
      cookies: a,
    })
    expect(logo.json()).toEqual({
      mimeType: 'image/png',
      base64: Buffer.from('png').toString('base64'),
    })
  })

  it('annonce une absence, previent l equipe, refuse celle d un autre patient', async () => {
    const b = await connecter(patientB)
    const intrus = await t.app.inject({
      method: 'POST',
      url: `/patient/appointments/${apA}/absence`,
      cookies: b,
      payload: { serviceId },
    })
    expect(intrus.statusCode).toBe(404)

    const a = await connecter(patientA)
    const res = await t.app.inject({
      method: 'POST',
      url: `/patient/appointments/${apA}/absence`,
      cookies: a,
      payload: { serviceId, note: 'Dentiste' },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().absenceAnnouncedAt).not.toBeNull()
    const ligne = await testDb.appointmentPatient.findUniqueOrThrow({
      where: { id: apB },
    })
    expect(ligne.absenceAnnouncedAt).toBeNull()

    // Le coordinateur, choisi dans les réglages, est prévenu (en tâche de fond).
    const coord = await testDb.user.findFirstOrThrow({
      where: { email: 'coord@test.fr' },
    })
    let notif = null
    for (let i = 0; i < 50 && !notif; i++) {
      notif = await testDb.notification.findFirst({
        where: { userId: coord.id, type: 'ABSENCE_ANNOUNCED' },
      })
      if (!notif) {
        await new Promise((r) => setTimeout(r, 20))
      }
    }
    expect(notif?.payload).toMatchObject({
      patientId: patientA,
      note: 'Dentiste',
    })

    // Une seconde annonce ne prévient pas une deuxième fois.
    await t.app.inject({
      method: 'POST',
      url: `/patient/appointments/${apA}/absence`,
      cookies: a,
      payload: { serviceId },
    })
    await new Promise((r) => setTimeout(r, 100))
    expect(
      await testDb.notification.count({
        where: { userId: coord.id, type: 'ABSENCE_ANNOUNCED' },
      }),
    ).toBe(1)

    // Onglet Absences des Tâches, puis « traitée ».
    const liste = await t.app.inject({
      method: 'GET',
      url: tenantUrl(estId, serviceId, '/appointment/absences-annoncees'),
      cookies: coordinateur,
    })
    expect(liste.statusCode).toBe(200)
    expect(liste.json()).toHaveLength(1)
    const [absence] = liste.json()
    expect(absence).toMatchObject({
      id: apA,
      absenceNote: 'Dentiste',
      absenceHandledAt: null,
    })
    const traitee = await t.app.inject({
      method: 'PATCH',
      url: tenantUrl(
        estId,
        serviceId,
        `/appointment/${absence.appointment.id}/patients/${apA}/absence-traitee`,
      ),
      cookies: coordinateur,
      payload: { handled: true },
    })
    expect(traitee.statusCode).toBe(204)
    const sansAnnonce = await t.app.inject({
      method: 'PATCH',
      url: tenantUrl(
        estId,
        serviceId,
        `/appointment/${absence.appointment.id}/patients/${apB}/absence-traitee`,
      ),
      cookies: coordinateur,
      payload: { handled: true },
    })
    expect(sansAnnonce.statusCode).toBe(404)
    const apres = await t.app.inject({
      method: 'GET',
      url: tenantUrl(estId, serviceId, '/appointment/absences-annoncees'),
      cookies: coordinateur,
    })
    expect(apres.json()[0].absenceHandledAt).not.toBeNull()
  })

  it('remet un document lisible du seul patient, et trace sa lecture', async () => {
    const partage = await t.app.inject({
      method: 'POST',
      url: portal(`/${patientA}/documents`),
      cookies: coordinateur,
      payload: {
        title: 'Mon programme',
        fileName: 'programme.pdf',
        mimeType: 'application/pdf',
        base64: Buffer.from('%PDF-1.4 test').toString('base64'),
      },
    })
    expect(partage.statusCode).toBe(201)
    const documentId = partage.json().id

    // L'équipe relit le PDF remis : nommé par son auteur, jamais compté comme lu.
    const relu = await t.app.inject({
      method: 'GET',
      url: portal(`/${patientA}/documents/${documentId}/file`),
      cookies: lecture,
    })
    expect(relu.statusCode).toBe(200)
    expect(relu.body).toBe('%PDF-1.4 test')
    const avant = await t.app.inject({
      method: 'GET',
      url: portal(`/${patientA}`),
      cookies: coordinateur,
    })
    expect(avant.json().documents[0]).toMatchObject({
      readAt: null,
      sharedByName: 'coord@test.fr',
    })
    expect(avant.json().account).toMatchObject({
      reminderPush: expect.any(Boolean),
      reminderEmail: expect.any(Boolean),
      pushDevices: expect.any(Number),
    })

    const b = await connecter(patientB)
    const vuParB = await t.app.inject({
      method: 'GET',
      url: '/patient/documents',
      cookies: b,
    })
    expect(vuParB.json()).toEqual([])
    const fichierParB = await t.app.inject({
      method: 'GET',
      url: `/patient/documents/${serviceId}/${documentId}/file`,
      cookies: b,
    })
    expect(fichierParB.statusCode).toBe(404)

    const a = await connecter(patientA)
    const fichier = await t.app.inject({
      method: 'GET',
      url: `/patient/documents/${serviceId}/${documentId}/file`,
      cookies: a,
    })
    expect(fichier.statusCode).toBe(200)
    expect(fichier.body).toBe('%PDF-1.4 test')
    const status = await t.app.inject({
      method: 'GET',
      url: portal(`/${patientA}`),
      cookies: coordinateur,
    })
    expect(status.json().documents[0].readAt).not.toBeNull()
  })

  it('rappelle la veille par e-mail sans appareil abonne, une seule fois', async () => {
    const b = await connecter(patientB)
    const prefs = await t.app.inject({
      method: 'GET',
      url: '/patient/me/reminders',
      cookies: b,
    })
    expect(prefs.json()).toMatchObject({ push: true, email: true })

    const endpoint = 'https://push.exemple.fr/abc'
    const abonne = await t.app.inject({
      method: 'PUT',
      url: '/patient/me/push',
      cookies: b,
      payload: { endpoint, keys: { p256dh: 'cle', auth: 'secret' } },
    })
    expect(abonne.statusCode).toBe(204)
    const oublie = await t.app.inject({
      method: 'DELETE',
      url: '/patient/me/push',
      cookies: b,
      payload: { endpoint },
    })
    expect(oublie.statusCode).toBe(204)
    expect(await testDb.patientPushSubscription.count()).toBe(0)

    const slot = await testDb.slot.create({
      data: {
        establishmentId: estId,
        serviceId,
        startDate: futur(9, '08:30'),
        endDate: futur(9, '09:30'),
        isIndividual: true,
        color: '#000000',
      },
    })
    const rdv = await testDb.appointment.create({
      data: {
        establishmentId: estId,
        serviceId,
        slotID: slot.id,
        startDate: futur(9, '08:30'),
        endDate: futur(9, '09:30'),
      },
    })
    await testDb.appointmentPatient.create({
      data: {
        establishmentId: estId,
        serviceId,
        appointmentId: rdv.id,
        patientId: patientB,
      },
    })
    // 18 h 30 à Paris la veille, quel que soit l'horaire d'été.
    const soir = dayjs
      .tz(`${futur(8).slice(0, 10)} 18:30`, 'Europe/Paris')
      .toDate()
    const { patientReminderDomain, tenantContext } = t.instances
    const run = () =>
      tenantContext.runAsSystem(() => patientReminderDomain.runOnce(soir))
    expect(await run()).toEqual({ push: 0, email: 1 })
    expect(lastMail('patient-reminder').to).toBe('claire@test.fr')
    expect(lastMail('patient-reminder').text).toContain(
      'vous avez rendez-vous demain à 8 h 30',
    )
    expect(await run()).toEqual({ push: 0, email: 0 })

    const coupe = await t.app.inject({
      method: 'PUT',
      url: '/patient/me/reminders',
      cookies: b,
      payload: { push: false, email: false },
    })
    expect(coupe.json()).toMatchObject({ push: false, email: false })
  })

  it('ouvre a un proche ce que le patient choisit, et le coupe des qu il le retire', async () => {
    const a = await connecter(patientA)
    const invite = await t.app.inject({
      method: 'POST',
      url: '/patient/proches',
      cookies: a,
      payload: {
        name: 'Claire Durand',
        relation: 'Épouse',
        email: 'proche@test.fr',
        scopes: ['agenda'],
      },
    })
    expect(invite.statusCode).toBe(200)
    const [invitee] = invite.json()
    expect(invitee).toMatchObject({ name: 'Claire Durand', scopes: ['agenda'] })
    const mail = lastMail('patient-caregiver-invitation')
    expect(mail.to).toBe('proche@test.fr')
    expect(mail.text).toContain('Michel')
    expect(mail.text).not.toContain('Cardio')

    const token = tokenOf(mail)
    await t.app.inject({
      method: 'POST',
      url: '/patient/auth/link',
      payload: { token },
    })
    const login = await t.app.inject({
      method: 'POST',
      url: '/patient/auth/code',
      payload: { token, code: codeOf(lastMail('patient-code')) },
    })
    expect(login.statusCode).toBe(200)
    const proche = cookiesOf(login)
    await t.app.inject({
      method: 'POST',
      url: '/patient/me/terms',
      cookies: proche,
      payload: { version: 'v1' },
    })
    const get = (url: string) =>
      t.app.inject({ method: 'GET', url, cookies: proche })

    const me = (await get('/patient/me')).json()
    expect(me).toMatchObject({
      firstName: 'Michel',
      email: 'proche@test.fr',
      proche: { name: 'Claire Durand', scopes: ['agenda'] },
    })
    const agenda = (await get('/patient/appointments')).json()
    expect(agenda.map((r: { id: string }) => r.id)).toContain(apA)
    expect(
      agenda.every(
        (r: { canAnnounceAbsence: boolean }) => !r.canAnnounceAbsence,
      ),
    ).toBe(true)
    expect((await get('/patient/documents')).json()).toEqual([])
    expect((await get('/patient/proches')).statusCode).toBe(403)
    const absence = await t.app.inject({
      method: 'POST',
      url: `/patient/appointments/${apA}/absence`,
      cookies: proche,
      payload: { serviceId },
    })
    expect(absence.statusCode).toBe(403)

    const ouvert = await t.app.inject({
      method: 'PATCH',
      url: `/patient/proches/${invitee.id}`,
      cookies: a,
      payload: { scopes: ['agenda', 'documents'] },
    })
    expect(ouvert.json()[0].scopes).toEqual(['agenda', 'documents'])
    expect((await get('/patient/documents')).json().length).toBeGreaterThan(0)

    const status = (
      await t.app.inject({
        method: 'GET',
        url: portal(`/${patientA}`),
        cookies: coordinateur,
      })
    ).json()
    expect(status.caregivers).toHaveLength(1)
    expect(status.logs).toContainEqual(
      expect.objectContaining({
        action: 'agenda.consulte',
        by: 'Claire Durand',
      }),
    )

    const retire = await t.app.inject({
      method: 'DELETE',
      url: `/patient/proches/${invitee.id}`,
      cookies: a,
    })
    expect(retire.json()).toEqual([])
    expect((await get('/patient/me')).statusCode).toBe(401)
  })

  it('coupe la session en cours a la revocation', async () => {
    const a = await connecter(patientA)
    const revoque = await t.app.inject({
      method: 'POST',
      url: portal(`/${patientA}/revoke`),
      cookies: coordinateur,
    })
    expect(revoque.statusCode).toBe(200)
    const apres = await t.app.inject({
      method: 'GET',
      url: '/patient/me',
      cookies: a,
    })
    expect(apres.statusCode).toBe(401)
  })

  it('repond pareil a une demande de lien pour une adresse inconnue', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/patient/auth/request',
      payload: { email: 'inconnu@test.fr' },
    })
    expect(res.statusCode).toBe(204)
    expect(sent).toHaveLength(0)
  })
})
