import dayjs from 'dayjs'

// « 1 h 15 », « 2 h », « 45 min » : la durée d'une plage, sans parenthèses.
export const dureeLisible = (start: Date | string, end: Date | string) => {
  const minutes = dayjs(end).diff(dayjs(start), 'minute')
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) {
    return `${m} min`
  }
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`
}

// En-tête des fiches (rendez-vous, créneau, modèle) : le jour, puis l'horaire en gras et la
// durée en pastille, plutôt qu'une phrase « Mercredi 2 décembre de 15:00 à 16:15 (1h15) ».
export function PlageHoraire({
  start,
  end,
}: {
  start?: Date | string
  end?: Date | string
}) {
  if (!start || !end) {
    return null
  }
  const jour = dayjs
    .utc(start)
    .format('dddd D MMMM')
    .replace(/^./, (c) => c.toUpperCase())
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-text-dark">
      <span>{jour}</span>
      <span aria-hidden="true" className="text-border-dark">
        ·
      </span>
      <span className="font-bold text-foreground tabular-nums">
        {dayjs.utc(start).format('HH:mm')} – {dayjs.utc(end).format('HH:mm')}
      </span>
      <span className="rounded bg-muted px-1.5 text-xs text-text-light">
        {dureeLisible(start, end)}
      </span>
    </div>
  )
}
