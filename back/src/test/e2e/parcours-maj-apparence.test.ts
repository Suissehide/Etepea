import { buildTestApp, type TestApp } from './setup/app'
import { testDb, truncateAll } from './setup/db'
import {
  createEstablishment,
  createService,
  createUser,
  signIn,
  tenantUrl,
} from './setup/fixtures'

// La mise à jour légère reporte couleur et description sans défaire le travail fait sur le planning.
describe('POST /pathway/refresh-appearance', () => {
  let t: TestApp
  let establishmentId: string
  let serviceId: string
  let cookies: { access_token: string }
  let templateId: string

  const url = (path: string) => tenantUrl(establishmentId, serviceId, path)

  const etape = (offsetDays: number, heure: number) =>
    testDb.slotTemplate.create({
      data: {
        startTime: new Date(Date.UTC(1970, 0, 1, heure)),
        endTime: new Date(Date.UTC(1970, 0, 1, heure + 1)),
        offsetDays,
        isIndividual: true,
        color: '#111111',
        description: 'Ancien titre',
        templateID: templateId,
        serviceId,
        establishmentId,
      },
    })

  beforeAll(async () => {
    await truncateAll()
    establishmentId = (await createEstablishment('E-MAJ-APPARENCE')).id
    serviceId = (await createService(establishmentId, 'S-MAJ-APPARENCE')).id
    await createUser({
      email: 'coord@maj-apparence.fr',
      memberships: [
        {
          establishmentId,
          role: 'MEMBER',
          services: [{ serviceId, role: 'COORDINATEUR' }],
        },
      ],
    })
    templateId = (
      await testDb.pathwayTemplate.create({
        data: {
          name: 'Réadaptation',
          color: '#f00',
          mainTag: 'RI',
          secondaryTags: [],
          serviceId,
          establishmentId,
        },
      })
    ).id
    t = await buildTestApp()
    cookies = await signIn(t.app, 'coord@maj-apparence.fr')
  })

  afterAll(async () => {
    await t.close()
  })

  it('met à jour couleur et titre, garde déplacement, suppression et verrou', async () => {
    const lundi = await etape(0, 9)
    const mardi = await etape(1, 10)
    const mercredi = await etape(2, 11)

    const res = await t.app.inject({
      method: 'POST',
      url: url('/pathway/instantiate'),
      cookies,
      payload: {
        pathwayTemplateID: templateId,
        startDate: '2027-03-01T00:00:00.000Z',
      },
    })
    expect(res.statusCode).toBe(200)
    const pathwayID = (res.json() as { id: string }).id
    const slots = await testDb.slot.findMany({
      where: { pathwayID },
      orderBy: { startDate: 'asc' },
    })
    expect(slots).toHaveLength(3)
    const [slotLundi, slotMardi, slotMercredi] = slots

    // Travail fait sur le planning : lundi déplacé au jeudi 15 h, mardi verrouillé, mercredi supprimé.
    const jeudi = new Date('2027-03-04T15:00:00.000Z')
    await testDb.slot.update({
      where: { id: slotLundi.id },
      data: {
        startDate: jeudi,
        endDate: new Date('2027-03-04T16:00:00.000Z'),
      },
    })
    await testDb.slotTemplate.update({
      where: { id: slotLundi.slotTemplateID },
      data: { startTime: jeudi },
    })
    await testDb.slot.update({
      where: { id: slotMardi.id },
      data: { locked: true },
    })
    await testDb.slot.update({
      where: { id: slotMercredi.id },
      data: { archivedAt: new Date() },
    })

    await testDb.slotTemplate.updateMany({
      where: { id: { in: [lundi.id, mardi.id, mercredi.id] } },
      data: { color: '#22aa22', description: 'Nouveau titre' },
    })

    const maj = await t.app.inject({
      method: 'POST',
      url: url('/pathway/refresh-appearance'),
      cookies,
      payload: {
        pathwayTemplateIDs: [templateId],
        fromDate: '2027-01-01T00:00:00.000Z',
      },
    })
    expect(maj.statusCode).toBe(200)
    expect(maj.json()).toEqual({
      pathwaysUpdated: 1,
      slotsUpdated: 2,
      slotsUnmatched: 0,
    })

    const apres = await testDb.slot.findMany({
      where: { pathwayID },
      include: { slotTemplate: true },
      orderBy: { startDate: 'asc' },
    })
    expect(apres).toHaveLength(3)
    const parId = new Map(apres.map((s) => [s.id, s]))

    const deplace = parId.get(slotLundi.id)
    expect(deplace?.startDate).toEqual(jeudi)
    expect(deplace?.slotTemplate.color).toBe('#22aa22')
    expect(deplace?.slotTemplate.description).toBe('Nouveau titre')

    const verrouille = parId.get(slotMardi.id)
    expect(verrouille?.locked).toBe(true)
    expect(verrouille?.slotTemplate.color).toBe('#22aa22')

    // Le supprimé reste supprimé et n'est pas réapparu sous un autre id.
    expect(parId.get(slotMercredi.id)?.archivedAt).not.toBeNull()
    expect(apres.filter((s) => s.archivedAt === null)).toHaveLength(2)

    const theorique = await testDb.slotTemplate.findUniqueOrThrow({
      where: { id: lundi.id },
    })
    expect(theorique.templateID).toBe(templateId)
  })

  it("relie chaque copie à son étape, même quand les deux créneaux du jour changent d'heure", async () => {
    templateId = (
      await testDb.pathwayTemplate.create({
        data: {
          name: 'Deux séances le lundi',
          color: '#0f0',
          mainTag: 'RI',
          secondaryTags: [],
          serviceId,
          establishmentId,
        },
      })
    ).id
    const matin = await etape(0, 9)
    const aprem = await etape(0, 14)

    const res = await t.app.inject({
      method: 'POST',
      url: url('/pathway/instantiate'),
      cookies,
      payload: {
        pathwayTemplateID: templateId,
        startDate: '2027-03-01T00:00:00.000Z',
      },
    })
    expect(res.statusCode).toBe(200)
    const pathwayID = (res.json() as { id: string }).id
    const [slotMatin, slotAprem] = await testDb.slot.findMany({
      where: { pathwayID },
      include: { slotTemplate: true },
      orderBy: { startDate: 'asc' },
    })
    expect(slotMatin.slotTemplate.sourceSlotTemplateID).toBe(matin.id)
    expect(slotAprem.slotTemplate.sourceSlotTemplateID).toBe(aprem.id)

    // Les deux séances changent d'heure : sans le lien, aucune ne serait reconnue.
    await testDb.slotTemplate.update({
      where: { id: slotMatin.slotTemplateID },
      data: { startTime: new Date(Date.UTC(1970, 0, 1, 11)) },
    })
    await testDb.slotTemplate.update({
      where: { id: slotAprem.slotTemplateID },
      data: { startTime: new Date(Date.UTC(1970, 0, 1, 16)) },
    })
    await testDb.slotTemplate.update({
      where: { id: matin.id },
      data: { color: '#a7f3d0' },
    })
    await testDb.slotTemplate.update({
      where: { id: aprem.id },
      data: { color: '#fde68a' },
    })

    const maj = await t.app.inject({
      method: 'POST',
      url: url('/pathway/refresh-appearance'),
      cookies,
      payload: {
        pathwayTemplateIDs: [templateId],
        fromDate: '2027-01-01T00:00:00.000Z',
      },
    })
    expect(maj.statusCode).toBe(200)
    expect(maj.json()).toEqual({
      pathwaysUpdated: 1,
      slotsUpdated: 2,
      slotsUnmatched: 0,
    })
    const copies = await testDb.slotTemplate.findMany({
      where: {
        id: { in: [slotMatin.slotTemplateID, slotAprem.slotTemplateID] },
      },
    })
    const couleur = new Map(copies.map((c) => [c.id, c.color]))
    expect(couleur.get(slotMatin.slotTemplateID)).toBe('#a7f3d0')
    expect(couleur.get(slotAprem.slotTemplateID)).toBe('#fde68a')
  })
})
