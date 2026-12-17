import { describe, expect, it } from 'vitest'

import type { PdfAppointmentsElement } from '../../../types/pdfDesign.ts'
import type { Slot } from '../../../types/slot.ts'
import { lignesEncart, lignesExemple } from './encart-rdv.ts'

const encart = (
  champs: Partial<PdfAppointmentsElement> = {},
): PdfAppointmentsElement => ({
  id: 'e',
  kind: 'appointments',
  x: 0,
  y: 0,
  w: 200,
  h: 100,
  rotation: 0,
  thematicIds: ['bilan'],
  title: 'Bilan de sortie',
  titleBold: true,
  titleItalic: false,
  rowBold: false,
  rowItalic: true,
  titleFontSize: 12,
  titleGap: 4,
  fontSize: 10.5,
  format: 'lieu',
  fill: '#ffffff',
  color: '#000000',
  maxRows: 2,
  ...champs,
})

const creneau = (
  id: string,
  startDate: string,
  thematicId: string,
  extra: Partial<Slot> = {},
) => ({ id, startDate, thematicId, soignants: [], ...extra }) as Slot

describe('encart rendez-vous', () => {
  const slots = [
    creneau('c', '2024-03-18T09:00:00.000Z', 'bilan', {
      soignants: [{ id: 's', name: 'Dr Martin' }],
    }),
    creneau('a', '2024-03-12T10:00:00.000Z', 'bilan', {
      location: { id: 'l', name: 'Salle 3' },
    }),
    creneau('x', '2024-03-13T10:00:00.000Z', 'autre'),
    creneau('b', '2024-03-14T14:30:00.000Z', 'bilan'),
  ]

  it('filtre par thematique, trie par date et coupe au maximum', () => {
    expect(lignesEncart(encart(), slots).map((l) => l.texte)).toEqual([
      'Mardi 12 mars · 10 h 00 · Salle 3',
      'Jeudi 14 mars · 14 h 30',
    ])
  })

  it('prend les soignants sans salle, et tout sans thematique choisie', () => {
    const lignes = lignesEncart(encart({ thematicIds: [], maxRows: 10 }), slots)
    expect(lignes).toHaveLength(4)
    expect(lignes[3].texte).toBe('Lundi 18 mars · 09 h 00 · Dr Martin')
  })

  it('suit le format choisi', () => {
    expect(lignesEncart(encart({ format: 'date' }), slots)[0].texte).toBe(
      'Mardi 12 mars',
    )
    expect(lignesEncart(encart({ format: 'heure' }), slots)[0].texte).toBe(
      'Mardi 12 mars · 10 h 00',
    )
  })

  it('montre autant de lignes fictives que le maximum', () => {
    const lignes = lignesExemple(encart({ maxRows: 4 }))
    expect(lignes.map((l) => l.texte)).toEqual([
      'Mardi 12 mars · 10 h 00 · Salle 3',
      'Jeudi 14 mars · 14 h 30 · Salle 3',
      'Lundi 18 mars · 09 h 00 · Bureau Dr Martin',
      'Mardi 19 mars · 10 h 00 · Salle 3',
    ])
  })
})
