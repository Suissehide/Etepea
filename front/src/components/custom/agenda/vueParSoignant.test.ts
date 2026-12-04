import { describe, expect, it } from 'vitest'

import { NO_SOIGNANT_KEY } from '@/constants/soignant.constant.ts'
import type { DaySlotRow } from '@/libs/utils.ts'
import type { Slot } from '@/types/slot.ts'
import { compterParSoignant } from './panneauAgenda.tsx'
import { disposer } from './vueParSoignant.tsx'

const row = (id: string, debut: string, fin: string) =>
  ({
    id,
    startDate: `2027-01-08T${debut}:00Z`,
    endDate: `2027-01-08T${fin}:00Z`,
  }) as DaySlotRow

describe('vue par soignant', () => {
  it('met côte à côte les créneaux qui se chevauchent, par groupe', () => {
    const { voie, voies } = disposer([
      row('a', '09:00', '10:00'),
      row('b', '09:30', '11:00'),
      row('c', '10:00', '10:30'),
      row('d', '14:00', '15:00'),
    ])
    expect(['a', 'b', 'c'].map((id) => voie.get(id))).toEqual([0, 1, 0])
    expect(voies.get('a')).toBe(2)
    expect([voie.get('d'), voies.get('d')]).toEqual([0, 1])
  })

  it('compte les créneaux par soignant, soignant masqué compris dans « Sans soignant »', () => {
    const slot = (ids: string[]) =>
      ({ slotTemplate: { soignants: ids.map((id) => ({ id })) } }) as Slot
    const compteurs = compterParSoignant(
      [slot(['k1', 'k2']), slot(['k1']), slot([]), slot(['cache'])],
      new Set(['cache']),
    )
    expect(compteurs.get('k1')).toBe(2)
    expect(compteurs.get('k2')).toBe(1)
    expect(compteurs.get(NO_SOIGNANT_KEY)).toBe(2)
  })
})
