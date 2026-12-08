import Boom from '@hapi/boom'
import dayjs from 'dayjs'

import { toStartOfWeek } from './date'

export type ForbiddenWeekLike = { startOfWeek: Date }

/**
 * Maps each logical week index of a pathway to an actual week offset that
 * skips forbidden weeks, so the pathway spans over them instead of being
 * shifted entirely.
 */
export function buildWeekMapping(
  startDate: Date | string,
  maxOffsetDays: number,
  forbiddenWeeks: ForbiddenWeekLike[],
): Map<number, number> {
  const adjustedStart = dayjs(startDate)

  const isWeekForbidden = (date: Date): boolean => {
    const weekStart = dayjs(toStartOfWeek(date))
    return forbiddenWeeks.some((fw) => {
      return weekStart.isSame(dayjs(fw.startOfWeek), 'day')
    })
  }

  const maxLogicalWeek = Math.floor(maxOffsetDays / 7)

  const weekMapping = new Map<number, number>()
  let actualWeekOffset = 0
  for (let logicalWeek = 0; logicalWeek <= maxLogicalWeek; logicalWeek++) {
    while (
      isWeekForbidden(adjustedStart.add(actualWeekOffset * 7, 'day').toDate())
    ) {
      actualWeekOffset++
      if (actualWeekOffset > logicalWeek + 52) {
        throw Boom.conflict(
          'Aucune date de début disponible dans les 52 prochaines semaines en raison des semaines interdites',
        )
      }
    }
    weekMapping.set(logicalWeek, actualWeekOffset)
    actualWeekOffset++
  }
  return weekMapping
}

/** Applies the forbidden-week week mapping to a single slot template offset. */
export function computeEffectiveOffset(
  originalOffset: number,
  weekMapping: Map<number, number>,
): number {
  const logicalWeek = Math.floor(originalOffset / 7)
  const dayInWeek = originalOffset % 7
  const actualWeek = weekMapping.get(logicalWeek) ?? logicalWeek
  return actualWeek * 7 + dayInWeek
}

type EtapeLike = { offsetDays: number; startTime: Date }

const memeHeure = (a: Date, b: Date) =>
  a.getUTCHours() === b.getUTCHours() && a.getUTCMinutes() === b.getUTCMinutes()

// Étape théorique d'un créneau placé : même décalage de jours (un déplacement ne le change pas), l'heure départage.
export function findSourceSlotTemplate<T extends EtapeLike>(
  placed: EtapeLike,
  etapes: T[],
  weekMapping: Map<number, number>,
): T | undefined {
  // Le décalage stocké intègre les semaines interdites ; le brut ne sert que si elles ont changé depuis.
  const effectif = etapes.filter(
    (e) =>
      computeEffectiveOffset(e.offsetDays, weekMapping) === placed.offsetDays,
  )
  const memeJour =
    effectif.length > 0
      ? effectif
      : etapes.filter((e) => e.offsetDays === placed.offsetDays)
  if (memeJour.length <= 1) {
    return memeJour[0]
  }
  const memeCreneau = memeJour.filter((e) =>
    memeHeure(e.startTime, placed.startTime),
  )
  return memeCreneau.length === 1 ? memeCreneau[0] : undefined
}

// Relie les créneaux d'un parcours à leurs étapes ; un ambigu reprend l'étape que les autres ont laissée.
// Ne sert plus qu'aux copies sans lien vers leur étape (voir linkSlotsToEtapes).
export function matchSlotsToEtapes<S extends EtapeLike, T extends EtapeLike>(
  placed: S[],
  etapes: T[],
  weekMapping: Map<number, number>,
): Map<S, T> {
  const liens = new Map<S, T>()
  for (const p of placed) {
    const etape = findSourceSlotTemplate(p, etapes, weekMapping)
    if (etape) {
      liens.set(p, etape)
    }
  }
  const prises = new Set<T>(liens.values())
  const libres = etapes.filter((e) => !prises.has(e))
  for (const p of placed.filter((x) => !liens.has(x))) {
    const etape = findSourceSlotTemplate(p, libres, weekMapping)
    if (etape) {
      liens.set(p, etape)
      libres.splice(libres.indexOf(etape), 1)
    }
  }
  return liens
}

type CopieLike = EtapeLike & { sourceSlotTemplateID: string | null }

// Le lien posé à l'instanciation fait foi ; seules les copies sans lien (ou dont l'étape a disparu) passent par l'heuristique.
export function linkSlotsToEtapes<
  S extends CopieLike,
  T extends EtapeLike & { id: string },
>(placed: S[], etapes: T[], weekMapping: Map<number, number>): Map<S, T> {
  const parID = new Map(etapes.map((e) => [e.id, e]))
  const liens = new Map<S, T>()
  for (const p of placed) {
    const etape = p.sourceSlotTemplateID
      ? parID.get(p.sourceSlotTemplateID)
      : undefined
    if (etape) {
      liens.set(p, etape)
    }
  }
  const prises = new Set<T>(liens.values())
  const devines = matchSlotsToEtapes(
    placed.filter((p) => !liens.has(p)),
    etapes.filter((e) => !prises.has(e)),
    weekMapping,
  )
  for (const [p, etape] of devines) {
    liens.set(p, etape)
  }
  return liens
}
