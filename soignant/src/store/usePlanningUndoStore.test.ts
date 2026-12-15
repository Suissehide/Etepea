import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SlotApi } from '../api/slot.api.ts'
import { SlotTemplateApi } from '../api/slotTemplate.api.ts'
import type { Slot } from '../types/slot.ts'
import type { SlotTemplate } from '../types/slotTemplate.ts'
import {
  recordUndo,
  undoDeleteTemplate,
  undoUpdateSlot,
  undoUpdateTemplate,
  usePlanningUndoStore,
} from './usePlanningUndoStore.ts'

vi.mock('../api/slot.api.ts', () => ({ SlotApi: { update: vi.fn() } }))
vi.mock('../api/slotTemplate.api.ts', () => ({
  SlotTemplateApi: { create: vi.fn(), update: vi.fn() },
}))

const runLast = async () => {
  const entry = usePlanningUndoStore.getState().pop()
  for (const result of (await entry?.steps) ?? []) {
    if (result.status === 'fulfilled') {
      await result.value.run()
    }
  }
  return entry
}

describe('usePlanningUndoStore', () => {
  beforeEach(() => {
    usePlanningUndoStore.getState().clear()
    vi.clearAllMocks()
  })

  it('remet les valeurs d’avant la modification, soignants compris', async () => {
    const slot = {
      id: 's1',
      startDate: 'a',
      endDate: 'b',
      soignants: [{ id: 'x' }],
    } as Slot
    recordUndo('Déplacement du créneau', [
      undoUpdateSlot(
        slot,
        { startDate: 'c', endDate: 'd', soignantIDs: [] },
        Promise.resolve(),
      ),
    ])

    expect((await runLast())?.label).toBe('Déplacement du créneau')
    expect(SlotApi.update).toHaveBeenCalledWith({
      id: 's1',
      startDate: 'a',
      endDate: 'b',
      soignantIDs: ['x'],
    })
  })

  it('ignore une action échouée et suit un modèle recréé', async () => {
    vi.mocked(SlotTemplateApi.create).mockResolvedValue({
      id: 't2',
    } as SlotTemplate)
    const template = { id: 't1', offsetDays: 0, soignants: [] }
    recordUndo('Déplacement du créneau', [
      undoUpdateTemplate(template, { offsetDays: 7 }, Promise.resolve()),
    ])
    recordUndo('Suppression du créneau', [
      undoDeleteTemplate(
        't1',
        { startTime: 'a', endTime: 'b', soignantIDs: [] },
        Promise.resolve(),
      ),
    ])
    recordUndo('Erreur', [
      undoUpdateTemplate(template, { offsetDays: 1 }, Promise.reject()),
    ])

    await runLast()
    expect(SlotTemplateApi.update).not.toHaveBeenCalled()
    await runLast()
    await runLast()
    expect(SlotTemplateApi.update).toHaveBeenCalledWith({
      id: 't2',
      offsetDays: 0,
    })
  })
})
