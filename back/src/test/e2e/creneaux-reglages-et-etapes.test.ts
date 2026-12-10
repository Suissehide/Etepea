import { buildTestApp, type TestApp } from './setup/app'
import { testDb, truncateAll } from './setup/db'
import {
  createEstablishment,
  createService,
  createUser,
  signIn,
  tenantUrl,
} from './setup/fixtures'

// Un créneau porte ses propres réglages et, s'il vient d'un parcours, le lien vers son étape.
describe('créneaux : réglages propres et lien vers l étape', () => {
  let t: TestApp
  let establishmentId: string
  let serviceId: string
  let autreServiceId: string
  let cookies: { access_token: string }

  const url = (path: string) => tenantUrl(establishmentId, serviceId, path)
  const scope = () => ({ serviceId, establishmentId })

  const inject = (
    method: 'POST' | 'PATCH' | 'DELETE',
    path: string,
    payload?: object,
  ) => t.app.inject({ method, url: url(path), cookies, payload })

  const parcoursTheorique = async (name: string) =>
    (
      await testDb.pathwayTemplate.create({
        data: {
          name,
          color: '#f00',
          mainTag: name.slice(0, 3).toUpperCase(),
          secondaryTags: [],
          ...scope(),
        },
      })
    ).id

  const etape = (
    templateID: string,
    offsetDays: number,
    heure: number,
    extra: object = {},
  ) =>
    testDb.slotTemplate.create({
      data: {
        startTime: new Date(Date.UTC(1970, 0, 1, heure)),
        endTime: new Date(Date.UTC(1970, 0, 1, heure + 1)),
        offsetDays,
        isIndividual: false,
        capacity: 6,
        color: '#111111',
        description: 'Gym douce',
        templateID,
        ...scope(),
        ...extra,
      },
    })

  const instancier = async (templateID: string, startDate: string) => {
    const res = await inject('POST', '/pathway/instantiate', {
      pathwayTemplateID: templateID,
      startDate,
    })
    expect(res.statusCode).toBe(200)
    const pathwayID = (res.json() as { id: string }).id
    const slots = await testDb.slot.findMany({
      where: { pathwayID },
      orderBy: { startDate: 'asc' },
      include: { soignantLinks: true },
    })
    return { pathwayID, slots }
  }

  const rendezVous = (slot: { id: string; startDate: Date; endDate: Date }) =>
    testDb.appointment.create({
      data: {
        slotID: slot.id,
        startDate: slot.startDate,
        endDate: slot.endDate,
        ...scope(),
      },
    })

  beforeAll(async () => {
    await truncateAll()
    establishmentId = (await createEstablishment('E-REGLAGES-CRENEAU')).id
    serviceId = (await createService(establishmentId, 'S-REGLAGES-CRENEAU')).id
    autreServiceId = (await createService(establishmentId, 'S-REGLAGES-AUTRE'))
      .id
    await createUser({
      email: 'coord@reglages-creneau.fr',
      memberships: [
        {
          establishmentId,
          role: 'MEMBER',
          services: [{ serviceId, role: 'COORDINATEUR' }],
        },
      ],
    })
    t = await buildTestApp()
    cookies = await signIn(t.app, 'coord@reglages-creneau.fr')
  })

  afterAll(async () => {
    await t.close()
  })

  it('supprimer une étape garde ses créneaux posés, avec leurs réglages, sans lien', async () => {
    const templateID = await parcoursTheorique('Suppression étape')
    const lundi = await etape(templateID, 0, 9)
    const { pathwayID, slots } = await instancier(
      templateID,
      '2027-05-03T00:00:00.000Z',
    )
    expect(slots).toHaveLength(1)
    expect(slots[0]?.stepID).toBe(lundi.id)

    const res = await inject('DELETE', `/slot-template/${lundi.id}`)
    expect(res.statusCode).toBe(204)

    const apres = await testDb.slot.findMany({ where: { pathwayID } })
    expect(apres).toHaveLength(1)
    expect(apres[0]).toMatchObject({
      id: slots[0]?.id,
      stepID: null,
      archivedAt: null,
      color: '#111111',
      description: 'Gym douce',
      capacity: 6,
      isIndividual: false,
    })
  })

  it('la mise à jour légère ne touche pas un créneau ajouté à la main au parcours', async () => {
    const templateID = await parcoursTheorique('Créneau manuel')
    const lundi = await etape(templateID, 0, 9)
    const { pathwayID } = await instancier(
      templateID,
      '2027-05-10T00:00:00.000Z',
    )
    const manuel = await testDb.slot.create({
      data: {
        startDate: new Date('2027-05-11T14:00:00.000Z'),
        endDate: new Date('2027-05-11T15:00:00.000Z'),
        isIndividual: true,
        color: '#abcdef',
        description: 'Ajout du cadre',
        pathwayID,
        ...scope(),
      },
    })
    await testDb.slotTemplate.update({
      where: { id: lundi.id },
      data: { color: '#22aa22', description: 'Nouveau titre' },
    })

    const maj = await inject('POST', '/pathway/refresh-appearance', {
      pathwayTemplateIDs: [templateID],
      fromDate: '2027-01-01T00:00:00.000Z',
    })
    expect(maj.statusCode).toBe(200)
    expect(maj.json()).toEqual({
      pathwaysUpdated: 1,
      slotsUpdated: 1,
      slotsUnmatched: 1,
    })

    const intact = await testDb.slot.findUniqueOrThrow({
      where: { id: manuel.id },
    })
    expect(intact).toMatchObject({
      color: '#abcdef',
      description: 'Ajout du cadre',
      stepID: null,
    })
    const pose = await testDb.slot.findFirstOrThrow({
      where: { pathwayID, stepID: lundi.id },
    })
    expect(pose.color).toBe('#22aa22')
  })

  it('la copie d un créneau de parcours garde l étape et prend les réglages et soignants envoyés', async () => {
    const templateID = await parcoursTheorique('Copie étape')
    const lundi = await etape(templateID, 0, 9)
    const { pathwayID, slots } = await instancier(
      templateID,
      '2027-05-17T00:00:00.000Z',
    )
    const original = slots[0]
    expect(original).toBeDefined()
    const soignant = await testDb.soignant.create({
      data: { name: 'Kiné copie', ...scope() },
    })
    const salle = await testDb.location.create({
      data: { name: 'Salle copie', ...scope() },
    })

    const res = await inject('POST', '/slot', {
      startDate: '2027-05-24T09:00:00.000Z',
      endDate: '2027-05-24T10:00:00.000Z',
      copiedFromSlotID: original?.id,
      color: '#333333',
      description: 'Gym copiée',
      isIndividual: false,
      capacity: 4,
      locationID: salle.id,
      soignantIDs: [soignant.id],
    })
    expect(res.statusCode).toBe(201)
    const copie = res.json()
    expect(copie).toMatchObject({
      stepID: lundi.id,
      color: '#333333',
      description: 'Gym copiée',
      capacity: 4,
      locationID: salle.id,
    })
    expect(copie.pathway.id).toBe(pathwayID)
    expect(copie.soignants.map((s: { id: string }) => s.id)).toEqual([
      soignant.id,
    ])

    // L'original n'a rien perdu.
    const intact = await testDb.slot.findUniqueOrThrow({
      where: { id: original?.id },
    })
    expect(intact).toMatchObject({ stepID: lundi.id, color: '#111111' })
  })

  it('la régénération ne double pas un créneau déplacé à la main qui a un rendez-vous', async () => {
    const templateID = await parcoursTheorique('Régénération')
    const lundi = await etape(templateID, 0, 9)
    const mardi = await etape(templateID, 1, 10)
    const { pathwayID, slots } = await instancier(
      templateID,
      '2027-06-07T00:00:00.000Z',
    )
    const [slotLundi, slotMardi] = slots
    if (!slotLundi || !slotMardi) {
      throw new Error('deux créneaux attendus')
    }
    // Lundi déplacé au jeudi 15 h et occupé ; mardi reste vide à sa place.
    const deplace = await testDb.slot.update({
      where: { id: slotLundi.id },
      data: {
        startDate: new Date('2027-06-10T15:00:00.000Z'),
        endDate: new Date('2027-06-10T16:00:00.000Z'),
      },
    })
    await rendezVous(deplace)

    const res = await inject('POST', '/pathway/regenerate', {
      pathwayTemplateIDs: [templateID],
      fromDate: '2027-01-01T00:00:00.000Z',
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({
      pathwaysUpdated: 1,
      slotsDeleted: 1,
      slotsKept: 1,
      slotsCreated: 1,
    })

    const apres = await testDb.slot.findMany({
      where: { pathwayID },
      orderBy: { startDate: 'asc' },
    })
    expect(apres.map((s) => s.stepID).sort()).toEqual(
      [lundi.id, mardi.id].sort(),
    )
    const gardé = apres.find((s) => s.stepID === lundi.id)
    expect(gardé?.id).toBe(slotLundi.id)
    expect(gardé?.startDate).toEqual(new Date('2027-06-10T15:00:00.000Z'))
  })

  it('la régénération limitée au vendredi matin ne touche que ces créneaux', async () => {
    const templateID = await parcoursTheorique('Vendredi matin')
    // Parcours démarré un lundi : lundi 9 h, vendredi 10 h et vendredi 14 h.
    const lundi = await etape(templateID, 0, 9)
    const vendrediMatin = await etape(templateID, 4, 10)
    const vendrediAprem = await etape(templateID, 4, 14)
    const { pathwayID, slots } = await instancier(
      templateID,
      '2027-06-07T00:00:00.000Z',
    )
    const avant = new Map(slots.map((s) => [s.stepID, s]))
    // Lundi déplacé au mardi à la main ; le soignant passe le vendredi matin de 10 h à 9 h.
    await testDb.slot.update({
      where: { id: avant.get(lundi.id)?.id },
      data: {
        startDate: new Date('2027-06-08T09:00:00.000Z'),
        endDate: new Date('2027-06-08T10:00:00.000Z'),
      },
    })
    await testDb.slotTemplate.update({
      where: { id: vendrediMatin.id },
      data: {
        startTime: new Date(Date.UTC(1970, 0, 1, 9)),
        endTime: new Date(Date.UTC(1970, 0, 1, 10)),
      },
    })
    const samedi = await etape(templateID, 5, 9)

    const res = await inject('POST', '/pathway/regenerate', {
      pathwayTemplateIDs: [templateID],
      fromDate: '2027-01-01T00:00:00.000Z',
      weekdays: [5],
      timeOfDay: 'MORNING',
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ slotsDeleted: 1, slotsCreated: 1 })

    const apres = new Map(
      (await testDb.slot.findMany({ where: { pathwayID } })).map((s) => [
        s.stepID,
        s,
      ]),
    )
    expect(apres.get(lundi.id)?.startDate).toEqual(
      new Date('2027-06-08T09:00:00.000Z'),
    )
    expect(apres.get(vendrediAprem.id)?.id).toBe(
      avant.get(vendrediAprem.id)?.id,
    )
    expect(apres.get(vendrediMatin.id)?.startDate).toEqual(
      new Date('2027-06-11T09:00:00.000Z'),
    )
    expect(apres.has(samedi.id)).toBe(false)
  })

  it('modifie thématique, capacité, salle et soignants d un créneau, et refuse une thématique ou une salle d un autre service', async () => {
    const thematique = await testDb.thematic.create({
      data: { name: 'Gym', ...scope() },
    })
    const salle = await testDb.location.create({
      data: { name: 'Salle modif', ...scope() },
    })
    const [a, b] = await Promise.all(
      ['Soignant A', 'Soignant B'].map((name) =>
        testDb.soignant.create({ data: { name, ...scope() } }),
      ),
    )
    const thematiqueEtrangere = await testDb.thematic.create({
      data: { name: 'Gym', serviceId: autreServiceId, establishmentId },
    })
    const salleEtrangere = await testDb.location.create({
      data: { name: 'Salle', serviceId: autreServiceId, establishmentId },
    })

    const cree = await inject('POST', '/slot', {
      startDate: '2027-07-05T09:00:00.000Z',
      endDate: '2027-07-05T10:00:00.000Z',
      color: '#fff',
      isIndividual: true,
      capacity: 1,
      soignantIDs: [a?.id],
    })
    expect(cree.statusCode).toBe(201)
    const id = cree.json().id as string

    const res = await inject('PATCH', `/slot/${id}`, {
      thematicId: thematique.id,
      capacity: 8,
      isIndividual: false,
      locationID: salle.id,
      soignantIDs: [b?.id],
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({
      thematicId: thematique.id,
      thematic: 'Gym',
      capacity: 8,
      isIndividual: false,
      locationID: salle.id,
    })
    expect(res.json().soignants.map((s: { id: string }) => s.id)).toEqual([
      b?.id,
    ])

    for (const corps of [
      { thematicId: thematiqueEtrangere.id },
      { locationID: salleEtrangere.id },
    ]) {
      const refus = await inject('PATCH', `/slot/${id}`, corps)
      expect(refus.statusCode).toBe(404)
    }
    const inchange = await testDb.slot.findUniqueOrThrow({ where: { id } })
    expect(inchange).toMatchObject({
      thematicId: thematique.id,
      locationID: salle.id,
    })
  })
})
