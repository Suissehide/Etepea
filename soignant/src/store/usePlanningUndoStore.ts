import { create } from 'zustand'

import { PathwayApi } from '../api/pathway.api.ts'
import { SlotApi } from '../api/slot.api.ts'
import { SlotTemplateApi } from '../api/slotTemplate.api.ts'
import type { Pathway } from '../types/pathway.ts'
import type { Slot, UpdateSlotParams } from '../types/slot.ts'
import type {
  CreateSlotTemplateParams,
  SlotTemplate,
  UpdateSlotTemplateParams,
} from '../types/slotTemplate.ts'

// `createdSlotID` : créneau créé par l'action, à vérifier (rendez-vous posés depuis ?) avant de l'annuler.
export type UndoStep = { run: () => Promise<unknown>; createdSlotID?: string }

export type UndoEntry = {
  label: string
  steps: Promise<PromiseSettledResult<UndoStep>[]>
}

const MAX_ENTRIES = 30

// Un modèle de créneau supprimé puis recréé change d'id : les actions plus anciennes suivent le nouveau.
const remappedTemplateIDs = new Map<string, string>()
const templateID = (id: string): string => {
  const next = remappedTemplateIDs.get(id)
  return next ? templateID(next) : id
}

type PlanningUndoState = {
  entries: UndoEntry[]
  record: (label: string, steps: Promise<UndoStep>[]) => void
  pop: () => UndoEntry | undefined
  clear: () => void
}

export const usePlanningUndoStore = create<PlanningUndoState>()((set, get) => ({
  entries: [],
  record: (label, steps) => {
    if (steps.length === 0) {
      return
    }
    const entry = { label, steps: Promise.allSettled(steps) }
    set(({ entries }) => ({
      entries: [...entries, entry].slice(-MAX_ENTRIES),
    }))
  },
  pop: () => {
    const { entries } = get()
    const last = entries.at(-1)
    set({ entries: entries.slice(0, -1) })
    return last
  },
  clear: () => {
    remappedTemplateIDs.clear()
    set({ entries: [] })
  },
}))

export const recordUndo = (label: string, steps: Promise<UndoStep>[]) =>
  usePlanningUndoStore.getState().record(label, steps)

// Créneau ou modèle tel qu'il était avant l'action.
export type UndoSnapshot = { id: string; soignants?: { id: string }[] }

const previousValues = (source: UndoSnapshot, changes: object) =>
  Object.fromEntries(
    Object.keys(changes)
      .filter((key) => key !== 'id')
      .map((key) => [
        key,
        key === 'soignantIDs'
          ? (source.soignants ?? []).map((s) => s.id)
          : source[key as keyof typeof source],
      ]),
  )

export const undoCreateSlot = (created: Promise<Slot>): Promise<UndoStep> =>
  created.then((slot) => ({
    createdSlotID: slot.id,
    run: () =>
      SlotApi.update({ id: slot.id, archivedAt: new Date().toISOString() }),
  }))

export const undoUpdateSlot = (
  slot: UndoSnapshot,
  changes: Omit<UpdateSlotParams, 'id'>,
  done: Promise<unknown>,
): Promise<UndoStep> =>
  done.then(() => ({
    run: () =>
      SlotApi.update({
        id: slot.id,
        ...(previousValues(slot, changes) as Omit<UpdateSlotParams, 'id'>),
      }),
  }))

export const undoArchiveSlots = (
  ids: string[],
  done: Promise<unknown>,
): Promise<UndoStep> =>
  done.then(() => ({
    run: () =>
      Promise.all(ids.map((id) => SlotApi.update({ id, archivedAt: null }))),
  }))

export const undoCreateTemplate = (
  created: Promise<SlotTemplate>,
): Promise<UndoStep> =>
  created.then((template) => ({
    run: () => SlotTemplateApi.delete(templateID(template.id)),
  }))

export const undoUpdateTemplate = (
  template: UndoSnapshot,
  changes: Omit<UpdateSlotTemplateParams, 'id'>,
  done: Promise<unknown>,
): Promise<UndoStep> =>
  done.then(() => ({
    run: () =>
      SlotTemplateApi.update({
        id: templateID(template.id),
        ...(previousValues(template, changes) as Omit<
          UpdateSlotTemplateParams,
          'id'
        >),
      }),
  }))

export const undoDeleteTemplate = (
  deletedID: string,
  params: CreateSlotTemplateParams,
  done: Promise<unknown>,
): Promise<UndoStep> =>
  done.then(() => ({
    run: async () => {
      const recreated = await SlotTemplateApi.create(params)
      remappedTemplateIDs.set(deletedID, recreated.id)
    },
  }))

export const undoInstantiatePathway = (
  created: Promise<Pathway>,
): Promise<UndoStep> =>
  created.then((pathway) => ({ run: () => PathwayApi.delete(pathway.id) }))
