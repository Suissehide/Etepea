// Le back écrit l'heure de Paris en UTC : on lit avec les accesseurs UTC.
const fmt = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'UTC' })

const dayFmt = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
const timeFmt = fmt({ hour: '2-digit', minute: '2-digit' })

export const day = (iso: string) => {
  const s = dayFmt.format(new Date(iso))
  return s.charAt(0).toUpperCase() + s.slice(1)
}
export const time = (iso: string) => timeFmt.format(new Date(iso))
export const hours = (s: { startDate: string; endDate: string }) =>
  `${time(s.startDate)} – ${time(s.endDate)}`

const partsFmt = fmt({ weekday: 'short', day: 'numeric', month: 'short' })
// « jeu. », « 10 », « déc. » : la tuile de date des séances.
export const dateParts = (iso: string) => {
  const parts = Object.fromEntries(
    partsFmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  )
  return { weekday: parts.weekday, day: parts.day, month: parts.month }
}
export const shortDay = (iso: string) => {
  const { weekday, day } = dateParts(iso)
  return `${weekday} ${day}`
}

// Date réelle (fuseau du navigateur) pour les dates d'événements journalisés.
export const realDate = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso))

const pad = (n: number) => String(n).padStart(2, '0')
const icsStamp = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`

// Titre neutre : l'agenda du téléphone peut être vu par d'autres.
export const downloadIcs = (seance: {
  id: string
  startDate: string
  endDate: string
  location: string | null
}) => {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Etepea//Espace patient//FR',
    'BEGIN:VEVENT',
    `UID:${seance.id}@etepea`,
    `DTSTAMP:${icsStamp(new Date())}Z`,
    `DTSTART;TZID=Europe/Paris:${icsStamp(new Date(seance.startDate))}`,
    `DTEND;TZID=Europe/Paris:${icsStamp(new Date(seance.endDate))}`,
    'SUMMARY:Rendez-vous Etepea',
    ...(seance.location
      ? [`LOCATION:${seance.location.replace(/[,;\\]/g, (c) => `\\${c}`)}`]
      : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  const url = URL.createObjectURL(
    new Blob([lines.join('\r\n')], { type: 'text/calendar' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'rendez-vous-etepea.ics'
  a.click()
  URL.revokeObjectURL(url)
}
