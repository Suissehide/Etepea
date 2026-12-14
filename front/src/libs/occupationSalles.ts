import dayjs, { type Dayjs } from 'dayjs'

import type { Location } from '../types/location.ts'
import type { Slot } from '../types/slot.ts'
import {
  getBookedPatientCount,
  getSlotCapacity,
  isSlotVisible,
} from './slotAvailability.ts'

// ponytail: plage d'ouverture fixe, 8 h – 17 h ; en faire un réglage du service le jour où un service ouvre autrement.
export const OUVERTURE = { debut: 8 * 60, fin: 17 * 60 }
const MINUTES_OUVERTES = OUVERTURE.fin - OUVERTURE.debut
export const JOURS_OUVRES = 5

export type Cellule = {
  /** Minutes de la plage d'ouverture où la salle accueille un créneau. */
  minutes: number
  /** Part de la plage d'ouverture occupée, entre 0 et 1. */
  taux: number
  creneaux: number
  /** Créneaux collectifs seulement : un individuel n'a pas de places à remplir. */
  inscrits: number
  places: number
  complets: number
}

export type LigneSalle = {
  salle: Location
  /** Du lundi au vendredi. */
  jours: Cellule[]
  semaine: Cellule
}

const minuteDuJour = (date: Dayjs) => date.hour() * 60 + date.minute()

/** Heures de séance : Paris écrites en UTC, on les lit telles quelles. */
export const bornesCreneau = (slot: Slot) => ({
  debut: minuteDuJour(dayjs.utc(slot.startDate)),
  fin: minuteDuJour(dayjs.utc(slot.endDate)),
})

export const estComplet = (slot: Slot) =>
  !slot.isIndividual && getBookedPatientCount(slot) >= getSlotCapacity(slot)

/** Créneau collectif qui propose plus de places que sa salle n'en a. */
export const depasseLaSalle = (slot: Slot, salle?: Location) =>
  !slot.isIndividual &&
  !!salle?.capacity &&
  getSlotCapacity(slot) > salle.capacity

// Les créneaux d'une salle se chevauchent parfois : on compte leur union, bornée à l'ouverture.
function minutesOccupees(creneaux: Slot[]): number {
  const intervalles = creneaux
    .map(bornesCreneau)
    .map(({ debut, fin }) => ({
      debut: Math.max(debut, OUVERTURE.debut),
      fin: Math.min(fin, OUVERTURE.fin),
    }))
    .filter(({ debut, fin }) => fin > debut)
    .sort((a, b) => a.debut - b.debut)
  let total = 0
  let fin = Number.NEGATIVE_INFINITY
  for (const i of intervalles) {
    total += Math.max(0, i.fin - Math.max(i.debut, fin))
    fin = Math.max(fin, i.fin)
  }
  return total
}

function cellule(creneaux: Slot[], jours = 1): Cellule {
  const collectifs = creneaux.filter((slot) => !slot.isIndividual)
  const minutes = minutesOccupees(creneaux)
  return {
    minutes,
    taux: minutes / (MINUTES_OUVERTES * jours),
    creneaux: creneaux.length,
    inscrits: collectifs.reduce((t, s) => t + getBookedPatientCount(s), 0),
    places: collectifs.reduce((t, s) => t + getSlotCapacity(s), 0),
    complets: collectifs.filter(estComplet).length,
  }
}

const cumul = (cellules: Cellule[]): Cellule => {
  const somme = (cle: keyof Cellule) => cellules.reduce((t, c) => t + c[cle], 0)
  const minutes = somme('minutes')
  return {
    minutes,
    taux: minutes / (MINUTES_OUVERTES * cellules.length),
    creneaux: somme('creneaux'),
    inscrits: somme('inscrits'),
    places: somme('places'),
    complets: somme('complets'),
  }
}

/** Créneaux tenus dans la salle ce jour-là, par heure de début. */
export function creneauxDuJour(
  slots: Slot[],
  salleID: string,
  jour: Dayjs,
): Slot[] {
  const cle = jour.format('YYYY-MM-DD')
  return slots
    .filter(
      (slot) =>
        slot.locationID === salleID &&
        isSlotVisible(slot) &&
        dayjs.utc(slot.startDate).format('YYYY-MM-DD') === cle,
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
}

/** Une ligne par salle, du lundi au vendredi de la semaine de `lundi`. */
export function occupationSemaine(
  slots: Slot[],
  salles: Location[],
  lundi: Dayjs,
): LigneSalle[] {
  return salles.map((salle) => {
    const jours = Array.from({ length: JOURS_OUVRES }, (_, i) =>
      cellule(creneauxDuJour(slots, salle.id, lundi.add(i, 'day'))),
    )
    return { salle, jours, semaine: cumul(jours) }
  })
}

export function occupationJour(slots: Slot[], salleID: string, jour: Dayjs) {
  return cellule(creneauxDuJour(slots, salleID, jour))
}

/** Les quatre chiffres en tête de la semaine. */
export function resume(lignes: LigneSalle[]) {
  const plusChargee = lignes.reduce<LigneSalle | undefined>(
    (max, l) => (l.semaine.taux > (max?.semaine.taux ?? 0) ? l : max),
    undefined,
  )
  return {
    moyenne: lignes.length
      ? lignes.reduce((t, l) => t + l.semaine.taux, 0) / lignes.length
      : 0,
    plusChargee,
    complets: lignes.reduce((t, l) => t + l.semaine.complets, 0),
    jamaisUtilisees: lignes.filter((l) => l.semaine.creneaux === 0),
  }
}

/** « 8 h 40 », « 9 h », « 45 min ». */
export function duree(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  if (h === 0) {
    return `${m} min`
  }
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`
}
