import dayjs, { type Dayjs } from 'dayjs'

import type { Location } from '../types/location.ts'
import type { Slot } from '../types/slot.ts'
import {
  getBookedPatientCount,
  getSlotCapacity,
  isSlotVisible,
} from './slotAvailability.ts'

export const JOURS_OUVRES = 5

/** Plage d'ouverture, en minutes depuis minuit. */
export type Plage = { debut: number; fin: number }

// Sans aucun créneau, une journée de service ordinaire.
const PLAGE_PAR_DEFAUT: Plage = { debut: 8 * 60, fin: 17 * 60 }

// `day()` : 0 le dimanche, 6 le samedi.
const enSemaine = (slot: Slot) => dayjs.utc(slot.startDate).day() % 6 !== 0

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

/**
 * Du premier début au dernier fin des créneaux en salle de la semaine, à l'heure pleine : la même
 * plage pour toutes les salles et tous les jours, sinon les taux ne se comparent plus.
 */
export function plageOuverture(slots: Slot[]): Plage {
  const bornes = slots
    .filter((s) => s.locationID && isSlotVisible(s) && enSemaine(s))
    .map(bornesCreneau)
  if (bornes.length === 0) {
    return PLAGE_PAR_DEFAUT
  }
  return {
    debut: Math.floor(Math.min(...bornes.map((b) => b.debut)) / 60) * 60,
    fin: Math.ceil(Math.max(...bornes.map((b) => b.fin)) / 60) * 60,
  }
}

/** « 8 h – 17 h » */
export const libellePlage = (plage: Plage) =>
  `${plage.debut / 60} h – ${plage.fin / 60} h`

export const estComplet = (slot: Slot) =>
  !slot.isIndividual && getBookedPatientCount(slot) >= getSlotCapacity(slot)

/** Créneau collectif qui propose plus de places que sa salle n'en a. */
export const depasseLaSalle = (slot: Slot, salle?: Location) =>
  !slot.isIndividual &&
  !!salle?.capacity &&
  getSlotCapacity(slot) > salle.capacity

// Les créneaux d'une salle se chevauchent parfois : on compte leur union, bornée à l'ouverture.
function minutesOccupees(creneaux: Slot[], plage: Plage): number {
  const intervalles = creneaux
    .map(bornesCreneau)
    .map(({ debut, fin }) => ({
      debut: Math.max(debut, plage.debut),
      fin: Math.min(fin, plage.fin),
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

function cellule(creneaux: Slot[], plage: Plage): Cellule {
  const collectifs = creneaux.filter((slot) => !slot.isIndividual)
  const minutes = minutesOccupees(creneaux, plage)
  return {
    minutes,
    taux: minutes / (plage.fin - plage.debut),
    creneaux: creneaux.length,
    inscrits: collectifs.reduce((t, s) => t + getBookedPatientCount(s), 0),
    places: collectifs.reduce((t, s) => t + getSlotCapacity(s), 0),
    complets: collectifs.filter(estComplet).length,
  }
}

const cumul = (cellules: Cellule[], plage: Plage): Cellule => {
  const somme = (cle: keyof Cellule) => cellules.reduce((t, c) => t + c[cle], 0)
  const minutes = somme('minutes')
  return {
    minutes,
    taux: minutes / ((plage.fin - plage.debut) * cellules.length),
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
  plage: Plage,
): LigneSalle[] {
  return salles.map((salle) => {
    const jours = Array.from({ length: JOURS_OUVRES }, (_, i) =>
      cellule(creneauxDuJour(slots, salle.id, lundi.add(i, 'day')), plage),
    )
    return { salle, jours, semaine: cumul(jours, plage) }
  })
}

export function occupationJour(
  slots: Slot[],
  salleID: string,
  jour: Dayjs,
  plage: Plage,
) {
  return cellule(creneauxDuJour(slots, salleID, jour), plage)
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
