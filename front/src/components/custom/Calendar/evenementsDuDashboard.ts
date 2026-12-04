import dayjs from 'dayjs'

import { getSlotTranches } from '../../../libs/slotAvailability.ts'
import { buildCalendarEventsFromSlots } from '../../../libs/utils.ts'
import type { Slot } from '../../../types/slot.ts'
import type { CalendarEvent } from './calendar.tsx'

// Événements du Dashboard (et de l'Agenda « Par soignant ») pour des créneaux déjà filtrés.
export const evenementsDuDashboard = (
  selection: Slot[],
  thematics: { id: string; duration?: number | null }[] | undefined,
  conflictLabels: Map<string, string[]>,
): CalendarEvent[] => {
  const filtered = selection.filter((s) => !s.slotTemplate?.internal)
  // Interne : sans « + » ni places libres, mais en fond pour partager les colonnes des autres créneaux.
  const internes = buildCalendarEventsFromSlots(
    selection.filter((s) => s.slotTemplate?.internal),
    [],
    conflictLabels,
  ).map((event) => ({ ...event, display: 'background' }))

  // Individuel : pré-découpé en tranches de la durée de sa thématique.
  const durations = new Map(thematics?.map((t) => [t.id, t.duration]))
  const slotEvents = buildCalendarEventsFromSlots(
    filtered,
    ['fillable'],
    conflictLabels,
  ).map((event, i) => {
    const template = filtered[i].slotTemplate
    const duration =
      template?.isIndividual &&
      !filtered[i].archivedAt &&
      durations.get(template.thematicId ?? '')
    return duration
      ? {
          ...event,
          extendedProps: {
            ...event.extendedProps,
            tranches: getSlotTranches(filtered[i], duration),
          },
        }
      : event
  })

  return [...slotEvents, ...internes].sort(
    (a, b) => dayjs(a.start).valueOf() - dayjs(b.start).valueOf(),
  )
}
