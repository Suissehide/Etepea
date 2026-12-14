// Le back écrit l'heure de Paris en UTC : on lit avec les accesseurs UTC.
const fmt = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'UTC' })

const dayFmt = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
const timeFmt = fmt({ hour: '2-digit', minute: '2-digit' })
const shortFmt = fmt({ day: 'numeric', month: 'long', year: 'numeric' })

export const day = (iso: string) => {
  const s = dayFmt.format(new Date(iso))
  return s.charAt(0).toUpperCase() + s.slice(1)
}
export const time = (iso: string) =>
  timeFmt.format(new Date(iso)).replace(':', ' h ')
export const shortDate = (iso: string) => shortFmt.format(new Date(iso))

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
