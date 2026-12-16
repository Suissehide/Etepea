import { describe, expect, it } from 'vitest'

import type { Pathway } from '../types/pathway.ts'
import type { PathwayTemplate } from '../types/pathwayTemplate.ts'
import type { Slot } from '../types/slot.ts'
import {
  creneauEnBrouillon,
  estBrouillon,
  sansCreneauxBrouillons,
  sansParcoursBrouillons,
  sansPlacesBrouillons,
} from './brouillon.ts'

const template = (id: string, draft?: boolean): PathwayTemplate => ({
  id,
  name: id,
  color: '#000',
  mainTag: id,
  secondaryTags: [],
  displayOrder: 0,
  transmissionNotesRequired: false,
  firstAppointmentOnly: false,
  optional: false,
  prerequisiteIDs: [],
  draft,
})

describe('parcours en brouillon', () => {
  it('ne prend pour brouillon que `draft: true`', () => {
    expect(estBrouillon({ draft: true })).toBe(true)
    expect(estBrouillon({ draft: false })).toBe(false)
    expect(estBrouillon({})).toBe(false)
    expect(estBrouillon(null)).toBe(false)
  })

  it('retire les parcours théoriques en brouillon', () => {
    const liste = [template('a', true), template('b', false), template('c')]
    expect(sansParcoursBrouillons(liste).map((t) => t.id)).toEqual(['b', 'c'])
  })

  it('retire les parcours placés et les créneaux des brouillons', () => {
    const places = [
      { id: 'p1', startDate: '', template: template('a', true) },
      { id: 'p2', startDate: '', template: template('b', false) },
      { id: 'p3', startDate: '', template: null },
    ] as Pathway[]
    expect(sansPlacesBrouillons(places).map((p) => p.id)).toEqual(['p2', 'p3'])

    const creneaux = places.map((pathway) => ({
      id: `s-${pathway.id}`,
      pathway,
    })) as Slot[]
    expect(creneauEnBrouillon(creneaux[0])).toBe(true)
    expect(sansCreneauxBrouillons(creneaux).map((s) => s.id)).toEqual([
      's-p2',
      's-p3',
    ])
  })
})
