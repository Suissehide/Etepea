import dayjs from 'dayjs'
import 'dayjs/locale/fr'
import utc from 'dayjs/plugin/utc'

import type { PdfAppointmentsElement } from '../../../types/pdfDesign.ts'
import type { Slot } from '../../../types/slot.ts'

dayjs.extend(utc)

// Partages par les deux moteurs, en points.
export const ENCART_MARGE = 10
export const ENCART_TITRE = 12
export const ENCART_LIGNE = 10.5

// Heures de seance = heure de Paris ecrite en UTC : on lit en UTC, comme le calendrier.
export const ligneEncart = (
  slot: Pick<Slot, 'startDate' | 'location' | 'soignants'>,
  format: PdfAppointmentsElement['format'],
): string => {
  const debut = dayjs.utc(slot.startDate).locale('fr')
  const jour = debut.format('ddd D MMMM')
  const parts = [jour.charAt(0).toUpperCase() + jour.slice(1)]
  if (format !== 'date') {
    parts.push(debut.format('HH [h] mm'))
  }
  if (format === 'lieu') {
    const lieu =
      slot.location?.name ||
      (slot.soignants ?? []).map((soignant) => soignant.name).join(', ')
    if (lieu) {
      parts.push(lieu)
    }
  }
  return parts.join(' · ')
}

export type LigneEncart = { cle: string; texte: string }

// Sans thematique choisie, l'encart prend tous les rendez-vous du patient.
export const lignesEncart = (
  element: PdfAppointmentsElement,
  slots: Slot[],
): LigneEncart[] =>
  slots
    .filter(
      (slot) =>
        element.thematicIds.length === 0 ||
        (!!slot.thematicId && element.thematicIds.includes(slot.thematicId)),
    )
    .sort((a, b) => dayjs.utc(a.startDate).diff(dayjs.utc(b.startDate)))
    .slice(0, element.maxRows)
    .map((slot) => ({
      cle: slot.id,
      texte: ligneEncart(slot, element.format),
    }))

const EXEMPLES = [
  { startDate: '2024-03-12T10:00:00.000Z', lieu: 'Salle 3' },
  { startDate: '2024-03-14T14:30:00.000Z', lieu: 'Salle 3' },
  { startDate: '2024-03-18T09:00:00.000Z', lieu: 'Bureau Dr Martin' },
]

// Dates fictives de l'editeur : les trois exemples, repetes de semaine en semaine.
export const lignesExemple = (element: PdfAppointmentsElement): LigneEncart[] =>
  Array.from({ length: element.maxRows }, (_, i) => {
    const exemple = EXEMPLES[i % EXEMPLES.length]
    const texte = ligneEncart(
      {
        startDate: dayjs
          .utc(exemple.startDate)
          .add(Math.floor(i / EXEMPLES.length), 'week')
          .toISOString(),
        location: { id: 'exemple', name: exemple.lieu },
        soignants: [],
      },
      element.format,
    )
    return { cle: `exemple-${i}`, texte }
  })
