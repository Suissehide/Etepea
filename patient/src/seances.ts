import { useQuery } from '@tanstack/react-query'

import { json, type Seance } from './api'

export const SEANCES_KEY = ['appointments']

export const useSeances = () =>
  useQuery({
    queryKey: SEANCES_KEY,
    queryFn: () => json<Seance[]>('/appointments'),
  })

// Heure de Paris écrite en UTC : « maintenant » doit être lu de la même façon.
export const parisNowAsUtc = () => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Paris',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  )
  return Date.UTC(
    +parts.year,
    +parts.month - 1,
    +parts.day,
    +parts.hour,
    +parts.minute,
  )
}

export const upcoming = (seances: Seance[]) => {
  const now = parisNowAsUtc()
  return seances.filter((s) => new Date(s.endDate).getTime() >= now)
}
