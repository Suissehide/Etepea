import dayjs, { type Dayjs } from 'dayjs'

import {
  hourBounds,
  layoutDay,
  type PlacedSlot,
} from '../../../../libs/pdfTimeGrid.ts'
import type { PlanningCycle } from '../../../../types/planningCycle.ts'
import type { Slot } from '../../../../types/slot.ts'
import { cycleWeekNumber } from '../../../../utils/weekCycle.ts'

export type PlanningWeek = {
  weekStart: Dayjs
  isoWeek: number
  /** Libellé affiché en titre de page : numéro de cycle ou numéro ISO. */
  weekLabel: string
  /** Semaine interdite : le service est fermé. */
  isClosed: boolean
  /** Bornes de l'axe horaire (minutes depuis minuit). */
  startMinute: number
  endMinute: number
  /** Index 0 = lundi … 4 = vendredi. */
  days: PlacedSlot[][]
  /** Créneaux longs sortis de la grille du jour (barre à leurs heures, étiquette dans un creux). */
  longSlots: LongSlot[][]
}

/**
 * Créneau long d'une journée chargée (maquette 34g) : une fine barre à ses vraies heures, dans une
 * bande réservée au bord droit du jour (`strip`), et son étiquette posée dans un creux de la
 * journée (`labelStart`–`labelEnd`), là où rien d'autre n'a lieu.
 */
export type LongSlot = {
  slot: Slot
  start: number
  end: number
  labelStart: number
  labelEnd: number
  strip: number
}

export type PlanningWeeksOptions = {
  /** Sortir les créneaux longs de la grille quand un creux peut accueillir leur étiquette. */
  longSlotsInGaps?: boolean
}

/** Un créneau est « long » à partir de 2 h 30. */
const LONG_SLOT_MINUTES = 150
/** Creux minimal pour y poser une étiquette (heure, thématique, soignant, salle). */
const MIN_LABEL_MINUTES = 45

type Range = { start: number; end: number }

const minuteOf = (date: string) => {
  const d = dayjs.utc(date)
  return d.hour() * 60 + d.minute()
}

const rangeOf = (slot: Slot): Range => ({
  start: minuteOf(slot.startDate),
  end: minuteOf(slot.endDate),
})

/** Le plus long intervalle de `within` que n'occupe aucune plage de `busy`. */
function longestFreeRange(within: Range, busy: Range[]): Range | null {
  const blocking = busy
    .filter((b) => b.start < within.end && within.start < b.end)
    .sort((a, b) => a.start - b.start)
  let best: Range | null = null
  let cursor = within.start
  for (const b of [...blocking, { start: within.end, end: within.end }]) {
    if (
      b.start > cursor &&
      (!best || b.start - cursor > best.end - best.start)
    ) {
      best = { start: cursor, end: b.start }
    }
    cursor = Math.max(cursor, b.end)
  }
  return best
}

/** Sépare les créneaux longs déplaçables (un creux les attend) du reste de la journée. */
export function splitLongSlots(daySlots: Slot[]): {
  rest: Slot[]
  longSlots: LongSlot[]
} {
  const candidates = daySlots
    .filter((slot) => {
      const { start, end } = rangeOf(slot)
      return end - start >= LONG_SLOT_MINUTES
    })
    .sort((a, b) => {
      const ra = rangeOf(a)
      const rb = rangeOf(b)
      return rb.end - rb.start - (ra.end - ra.start)
    })
  const longSlots: LongSlot[] = []
  for (const slot of candidates) {
    const range = rangeOf(slot)
    const busy = [
      ...daySlots
        .filter(
          (other) => other !== slot && !longSlots.some((l) => l.slot === other),
        )
        .map(rangeOf),
      ...longSlots.map((l) => ({ start: l.labelStart, end: l.labelEnd })),
    ]
    const free = longestFreeRange(range, busy)
    // Un créneau que rien ne chevauche garde sa place : il n'a aucune raison de bouger.
    const chevauche =
      free !== null && free.end - free.start < range.end - range.start
    if (chevauche && free.end - free.start >= MIN_LABEL_MINUTES) {
      const strip = longSlots.filter(
        (l) => l.start < range.end && range.start < l.end,
      ).length
      longSlots.push({
        slot,
        ...range,
        labelStart: free.start,
        labelEnd: free.end,
        strip,
      })
    }
  }
  return {
    rest: daySlots.filter((slot) => !longSlots.some((l) => l.slot === slot)),
    longSlots,
  }
}

/** Le PDF reprend la vue calendrier, qui masque samedi et dimanche. */
const WEEKDAY_COUNT = 5

const dayKeyOf = (date: string) => dayjs.utc(date).format('YYYY-MM-DD')

/** Numéro affiché dans le planning : position dans le cycle, sinon numéro ISO. */
export const weekLabelOf = (weekStart: Dayjs, cycle?: PlanningCycle | null) =>
  cycle
    ? `${cycleWeekNumber(weekStart, cycle) ?? '—'}`
    : `${weekStart.isoWeek()}`

const isWeekday = (slot: Slot) =>
  dayjs.utc(slot.startDate).isoWeekday() <= WEEKDAY_COUNT

/**
 * Découpe les créneaux en `weekCount` semaines consécutives à partir de
 * `firstWeekStart`, attendu en UTC et positionné sur un lundi. Les semaines
 * sans créneau sont conservées : l'utilisateur a demandé un nombre de semaines
 * fixe, pas seulement celles qui sont remplies.
 */
export function buildPlanningWeeks(
  slots: Slot[],
  firstWeekStart: Dayjs,
  weekCount: number,
  forbiddenWeekStarts: string[] = [],
  cycle?: PlanningCycle | null,
  { longSlotsInGaps = true }: PlanningWeeksOptions = {},
): PlanningWeek[] {
  const closedWeekKeys = new Set(
    forbiddenWeekStarts.map((date) =>
      dayjs.utc(date).startOf('isoWeek').format('YYYY-MM-DD'),
    ),
  )

  const weekdaySlots = slots.filter(isWeekday)

  return Array.from({ length: weekCount }, (_, weekIndex) => {
    const weekStart = firstWeekStart.add(weekIndex * 7, 'day')
    const dayKeys = Array.from({ length: WEEKDAY_COUNT }, (_, dayIndex) =>
      weekStart.add(dayIndex, 'day').format('YYYY-MM-DD'),
    )
    const weekSlots = weekdaySlots.filter((slot) =>
      dayKeys.includes(dayKeyOf(slot.startDate)),
    )

    const split = dayKeys.map((dayKey) => {
      const daySlots = weekSlots.filter(
        (slot) => dayKeyOf(slot.startDate) === dayKey,
      )
      return longSlotsInGaps
        ? splitLongSlots(daySlots)
        : { rest: daySlots, longSlots: [] }
    })
    const days = split.map(({ rest }) => layoutDay(rest))
    const longSlots = split.map((day) => day.longSlots)
    // Les barres comptent dans les bornes de l'axe, comme les autres créneaux.
    const [startMinute, endMinute] = hourBounds([
      ...days,
      longSlots.flat().map((l) => ({ ...l, lane: 0, laneCount: 1, span: 1 })),
    ])
    const isClosed = closedWeekKeys.has(weekStart.format('YYYY-MM-DD'))

    return {
      weekStart,
      isoWeek: weekStart.isoWeek(),
      weekLabel:
        isClosed && weekSlots.length > 0
          ? 'bonus'
          : weekLabelOf(weekStart, cycle),
      isClosed,
      startMinute,
      endMinute,
      days,
      longSlots,
    }
  })
}
