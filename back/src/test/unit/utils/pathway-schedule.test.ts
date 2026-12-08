import {
  findSourceSlotTemplate,
  linkSlotsToEtapes,
  matchSlotsToEtapes,
} from '../../../main/utils/pathway-schedule'

const etape = (id: string, offsetDays: number, heure: string) => ({
  id,
  offsetDays,
  startTime: new Date(`1970-01-01T${heure}:00Z`),
})

describe('findSourceSlotTemplate', () => {
  const sansSemaineInterdite = new Map([
    [0, 0],
    [1, 1],
  ])
  const etapes = [
    etape('lundi-matin', 0, '09:00'),
    etape('lundi-aprem', 0, '14:00'),
    etape('mardi', 1, '10:00'),
  ]

  it("retrouve l'étape seule de son jour, même déplacée d'heure", () => {
    const place = etape('', 1, '16:30')
    expect(
      findSourceSlotTemplate(place, etapes, sansSemaineInterdite)?.id,
    ).toBe('mardi')
  })

  it("départage deux étapes du même jour par l'heure", () => {
    const place = etape('', 0, '14:00')
    expect(
      findSourceSlotTemplate(place, etapes, sansSemaineInterdite)?.id,
    ).toBe('lundi-aprem')
  })

  it('laisse un créneau ambigu de côté plutôt que de deviner', () => {
    const place = etape('', 0, '11:00')
    expect(
      findSourceSlotTemplate(place, etapes, sansSemaineInterdite),
    ).toBeUndefined()
  })

  it('suit le décalage dû à une semaine interdite', () => {
    const semaine2Decalee = new Map([
      [0, 0],
      [1, 2],
    ])
    const place = etape('', 15, '08:00')
    expect(
      findSourceSlotTemplate(
        place,
        [etape('semaine2', 8, '08:00')],
        semaine2Decalee,
      )?.id,
    ).toBe('semaine2')
  })

  it("ne confond pas l'étape décalée avec celle dont le décalage brut tombe le même jour", () => {
    const semaine1Interdite = new Map([
      [0, 0],
      [1, 2],
      [2, 3],
    ])
    // Semaine 1 interdite : l'étape du jour 8 tombe au jour 15, comme le brut de l'étape du jour 15.
    const place = etape('', 15, '09:45')
    expect(
      findSourceSlotTemplate(
        place,
        [etape('jour8', 8, '09:45'), etape('jour15', 15, '09:45')],
        semaine1Interdite,
      )?.id,
    ).toBe('jour8')
  })
})

describe('matchSlotsToEtapes', () => {
  const mapping = new Map([[0, 0]])
  const matin = etape('matin', 0, '09:00')
  const aprem = etape('aprem', 0, '14:00')

  it("rend à un créneau déplacé d'heure l'étape que l'autre créneau du jour a laissée", () => {
    const resteEnPlace = etape('a', 0, '14:00')
    const deplace = etape('b', 0, '17:30')
    const liens = matchSlotsToEtapes(
      [deplace, resteEnPlace],
      [matin, aprem],
      mapping,
    )
    expect(liens.get(resteEnPlace)?.id).toBe('aprem')
    expect(liens.get(deplace)?.id).toBe('matin')
  })

  it("ne devine pas quand les deux créneaux du jour ont changé d'heure", () => {
    const liens = matchSlotsToEtapes(
      [etape('a', 0, '11:00'), etape('b', 0, '16:00')],
      [matin, aprem],
      mapping,
    )
    expect(liens.size).toBe(0)
  })
})

describe('linkSlotsToEtapes', () => {
  const mapping = new Map([[0, 0]])
  const matin = etape('matin', 0, '09:00')
  const aprem = etape('aprem', 0, '14:00')
  const copie = (
    id: string,
    offsetDays: number,
    heure: string,
    sourceSlotTemplateID: string | null,
  ) => ({ ...etape(id, offsetDays, heure), sourceSlotTemplateID })

  it("suit le lien vers l'étape même quand les deux créneaux du jour ont changé d'heure", () => {
    const a = copie('a', 0, '11:00', 'aprem')
    const b = copie('b', 0, '16:00', 'matin')
    const liens = linkSlotsToEtapes([a, b], [matin, aprem], mapping)
    expect(liens.get(a)?.id).toBe('aprem')
    expect(liens.get(b)?.id).toBe('matin')
  })

  it("devine une copie sans lien parmi les étapes qu'aucun lien n'a prises", () => {
    const liee = copie('a', 0, '09:00', 'aprem')
    const sansLien = copie('b', 0, '17:30', null)
    const liens = linkSlotsToEtapes([liee, sansLien], [matin, aprem], mapping)
    expect(liens.get(liee)?.id).toBe('aprem')
    expect(liens.get(sansLien)?.id).toBe('matin')
  })

  it("retombe sur l'heuristique quand l'étape liée n'est plus dans le parcours", () => {
    const orpheline = copie('a', 0, '14:00', 'supprimee')
    const liens = linkSlotsToEtapes([orpheline], [matin, aprem], mapping)
    expect(liens.get(orpheline)?.id).toBe('aprem')
  })
})
