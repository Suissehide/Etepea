import { describe, expect, it } from 'vitest'

import { NO_SOIGNANT_KEY } from '@/constants/soignant.constant.ts'
import type { DaySlotRow } from '@/libs/utils.ts'
import type { Slot } from '@/types/slot.ts'
import { compterParSoignant } from './panneauAgenda.tsx'
import { voies } from './vueParSoignant.tsx'

const row = (id: string, debut: string, fin: string) =>
  ({
    id,
    startDate: `2027-01-08T${debut}:00Z`,
    endDate: `2027-01-08T${fin}:00Z`,
  }) as DaySlotRow

describe('vue par soignant', () => {
  it('met côte à côte les créneaux qui se chevauchent, réutilise une voie libérée', () => {
    const { voieDe, total } = voies([
      row('a', '09:00', '10:00'),
      row('b', '09:30', '11:00'),
      row('c', '10:00', '10:30'),
    ])
    expect(total).toBe(2)
    expect([voieDe.get('a'), voieDe.get('b'), voieDe.get('c')]).toEqual([
      0, 1, 0,
    ])
  })

  it('compte les créneaux par soignant, sans soignant à part', () => {
    const slot = (ids: string[]) =>
      ({ slotTemplate: { soignants: ids.map((id) => ({ id })) } }) as Slot
    const compteurs = compterParSoignant([
      slot(['k1', 'k2']),
      slot(['k1']),
      slot([]),
    ])
    expect(compteurs.get('k1')).toBe(2)
    expect(compteurs.get('k2')).toBe(1)
    expect(compteurs.get(NO_SOIGNANT_KEY)).toBe(1)
  })
})
