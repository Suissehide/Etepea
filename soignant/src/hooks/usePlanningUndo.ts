import { useToast } from '@etepea/ui/useToast'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { SlotApi } from '../api/slot.api.ts'
import {
  PATHWAY,
  PATHWAY_TEMPLATE,
  SLOT,
  SLOT_TEMPLATE,
} from '../constants/process.constant.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import {
  recordUndo,
  type UndoStep,
  usePlanningUndoStore,
} from '../store/usePlanningUndoStore.ts'

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    !!target.closest('input, textarea, select, [role="dialog"]'))

const isUndoShortcut = (event: KeyboardEvent) =>
  event.key.toLowerCase() === 'z' &&
  (event.ctrlKey || event.metaKey) &&
  !event.shiftKey &&
  !event.altKey

// Bouton « Annuler » et Ctrl+Z du Planning.
export const usePlanningUndo = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const undoLabel = usePlanningUndoStore((state) => state.entries.at(-1)?.label)
  const undoing = useRef(false)
  const [undoConfirm, setUndoConfirm] = useState<{
    label: string
    steps: UndoStep[]
    appointments: number
  } | null>(null)

  // La pile vit avec la page : un changement de service la démonte, donc la vide.
  useEffect(() => () => usePlanningUndoStore.getState().clear(), [])

  const runUndo = async (label: string, steps: UndoStep[]) => {
    try {
      await Promise.all(steps.map((step) => step.run()))
      toast({ title: `Annulé : ${label}`, severity: TOAST_SEVERITY.SUCCESS })
    } catch (error) {
      toast({
        title: `Impossible d'annuler : ${label}`,
        message: error instanceof Error ? error.message : undefined,
        severity: TOAST_SEVERITY.ERROR,
      })
    } finally {
      undoing.current = false
      await Promise.all(
        [
          SLOT.GET_ALL,
          SLOT_TEMPLATE.GET_ALL,
          PATHWAY_TEMPLATE.GET_ALL,
          PATHWAY.GET_ALL,
        ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      )
    }
  }

  const handleUndo = async () => {
    if (undoing.current) {
      return
    }
    const entry = usePlanningUndoStore.getState().pop()
    if (!entry) {
      return
    }
    undoing.current = true
    const steps = (await entry.steps).flatMap((result) =>
      result.status === 'fulfilled' ? [result.value] : [],
    )
    // Annuler une création archive le créneau : prévenir s'il a reçu des patients depuis.
    const created = await Promise.all(
      steps.flatMap((step) =>
        step.createdSlotID
          ? [SlotApi.getByID(step.createdSlotID).catch(() => undefined)]
          : [],
      ),
    )
    const appointments = created.reduce(
      (count, slot) => count + (slot?.appointments?.length ?? 0),
      0,
    )
    if (appointments > 0) {
      setUndoConfirm({ label: entry.label, steps, appointments })
      return
    }
    await runUndo(entry.label, steps)
  }

  const cancelUndo = () => {
    if (undoConfirm) {
      recordUndo(
        undoConfirm.label,
        undoConfirm.steps.map((step) => Promise.resolve(step)),
      )
    }
    undoing.current = false
    setUndoConfirm(null)
  }

  const handleUndoRef = useRef(handleUndo)
  handleUndoRef.current = handleUndo
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isUndoShortcut(event) && !isTyping(event.target)) {
        event.preventDefault()
        void handleUndoRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const confirmUndo = () => {
    if (undoConfirm) {
      void runUndo(undoConfirm.label, undoConfirm.steps)
    }
    setUndoConfirm(null)
  }

  return { undoLabel, handleUndo, undoConfirm, confirmUndo, cancelUndo }
}
