import {
  findSourceSlotTemplate,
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
