import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import { describe, expect, it } from 'vitest'

import type { Location } from '../types/location.ts'
import type { Slot } from '../types/slot.ts'
import {
  depasseLaSalle,
  duree,
  occupationJour,
  occupationSemaine,
  plageOuverture,
  resume,
} from './occupationSalles.ts'

dayjs.extend(utc)

const salle = (id: string, capacity?: number): Location => ({
  id,
  name: id,
  capacity,
})

const creneau = (
  locationID: string,
  start: string,
  end: string,
  { patients = 0, capacity = 10, isIndividual = false } = {},
): Slot =>
  ({
    id: `${locationID}-${start}`,
    locationID,
    startDate: `${start}:00.000Z`,
    endDate: `${end}:00.000Z`,
    locked: false,
    isIndividual,
    capacity,
    soignants: [],
    appointments: [
      {
        appointmentPatients: Array.from({ length: patients }, () => ({})),
      },
    ],
  }) as unknown as Slot

const lundi = dayjs.utc('2027-01-04')
const huitDixSept = { debut: 8 * 60, fin: 17 * 60 }

describe('occupation des salles', () => {
  it('compte une seule fois deux créneaux qui se chevauchent, bornés à 8 h – 17 h', () => {
    const slots = [
      creneau('a', '2027-01-04T07:00', '2027-01-04T10:00'),
      creneau('a', '2027-01-04T09:00', '2027-01-04T11:00'),
      creneau('a', '2027-01-04T16:00', '2027-01-04T19:00'),
    ]
    const jour = occupationJour(slots, 'a', lundi, huitDixSept)
    // 8 h – 11 h puis 16 h – 17 h
    expect(jour.minutes).toBe(240)
    expect(jour.taux).toBeCloseTo(240 / 540)
    expect(jour.creneaux).toBe(3)
  })

  it('cumule inscrits, places et complets des créneaux collectifs seulement', () => {
    const slots = [
      creneau('a', '2027-01-04T09:00', '2027-01-04T10:00', {
        patients: 10,
        capacity: 10,
      }),
      creneau('a', '2027-01-04T10:00', '2027-01-04T11:00', {
        patients: 4,
        capacity: 10,
      }),
      creneau('a', '2027-01-04T11:00', '2027-01-04T12:00', {
        patients: 1,
        isIndividual: true,
      }),
    ]
    expect(occupationJour(slots, 'a', lundi, huitDixSept)).toMatchObject({
      inscrits: 14,
      places: 20,
      complets: 1,
    })
  })

  it('calcule la semaine sur cinq jours et résume les salles', () => {
    const slots = [
      creneau('a', '2027-01-04T08:00', '2027-01-04T17:00'),
      creneau('a', '2027-01-05T08:00', '2027-01-05T17:00'),
      // samedi : hors de la semaine affichée
      creneau('a', '2027-01-09T08:00', '2027-01-09T17:00'),
    ]
    const lignes = occupationSemaine(
      slots,
      [salle('a'), salle('b')],
      lundi,
      huitDixSept,
    )
    expect(lignes[0]?.jours.map((j) => j.taux)).toEqual([1, 1, 0, 0, 0])
    expect(lignes[0]?.semaine.taux).toBeCloseTo(0.4)
    const r = resume(lignes)
    expect(r.plusChargee?.salle.id).toBe('a')
    expect(r.moyenne).toBeCloseTo(0.2)
    expect(r.jamaisUtilisees.map((l) => l.salle.id)).toEqual(['b'])
  })

  it('prend la plage du premier au dernier créneau de la semaine, à l heure pleine', () => {
    const slots = [
      creneau('a', '2027-01-04T08:30', '2027-01-04T10:00'),
      creneau('b', '2027-01-07T13:00', '2027-01-07T18:15'),
      // samedi : ne compte pas
      creneau('a', '2027-01-09T06:00', '2027-01-09T20:00'),
    ]
    expect(plageOuverture(slots)).toEqual({ debut: 8 * 60, fin: 19 * 60 })
    expect(plageOuverture([])).toEqual(huitDixSept)
  })

  it('signale un créneau qui propose plus de places que la salle', () => {
    const c = creneau('a', '2027-01-04T09:00', '2027-01-04T10:00', {
      capacity: 10,
    })
    expect(depasseLaSalle(c, salle('a', 8))).toBe(true)
    expect(depasseLaSalle(c, salle('a', 12))).toBe(false)
    expect(depasseLaSalle(c, salle('a'))).toBe(false)
  })

  it('écrit les durées', () => {
    expect(duree(520)).toBe('8 h 40')
    expect(duree(540)).toBe('9 h')
    expect(duree(45)).toBe('45 min')
  })
})
