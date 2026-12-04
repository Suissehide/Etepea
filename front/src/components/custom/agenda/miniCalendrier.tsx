import dayjs, { type Dayjs } from 'dayjs'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { cn } from '../../../libs/utils.ts'

// Clés distinctes, première lettre affichée.
const JOURS = ['L', 'Ma', 'Me', 'J', 'V', 'S', 'D']

// Mois du jour choisi : semaine affichée en bleu pâle, jour choisi en bleu plein.
export default function MiniCalendrier({
  value,
  onChange,
}: {
  value: Dayjs
  onChange: (jour: Dayjs) => void
}) {
  const [mois, setMois] = useState(value.startOf('month'))
  const [suivi, setSuivi] = useState(value)
  // Le jour change ailleurs (bande des jours, lien) : le mois affiché le suit.
  if (!suivi.isSame(value, 'day')) {
    setSuivi(value)
    setMois(value.startOf('month'))
  }
  const debut = mois.isoWeekday(1)
  const semaines = Math.ceil((mois.diff(debut, 'day') + mois.daysInMonth()) / 7)
  const jours = Array.from({ length: semaines * 7 }, (_, i) =>
    debut.add(i, 'day'),
  )
  const today = dayjs.utc().startOf('day')

  return (
    <div className="shrink-0 rounded-xl border border-border bg-white px-3 py-3">
      <div className="flex items-center justify-between pb-2 pl-1">
        <p className="text-sm font-semibold text-foreground capitalize">
          {mois.format('MMMM YYYY')}
        </p>
        <div className="flex">
          <button
            type="button"
            aria-label="Mois précédent"
            onClick={() => setMois(mois.subtract(1, 'month'))}
            className="cursor-pointer rounded p-1 text-text-light hover:bg-muted"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Mois suivant"
            onClick={() => setMois(mois.add(1, 'month'))}
            className="cursor-pointer rounded p-1 text-text-light hover:bg-muted"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
        {JOURS.map((jour) => (
          <span key={jour} className="py-0.5 text-text-light">
            {jour[0]}
          </span>
        ))}
        {jours.map((jour) => {
          const choisi = jour.isSame(value, 'day')
          const semaine = jour.isSame(value, 'isoWeek')
          const horsMois = !jour.isSame(mois, 'month')
          // La semaine choisie forme une seule bande, le jour choisi en bleu plein dedans.
          return (
            <div
              key={jour.toISOString()}
              className={cn(
                semaine && 'bg-primary/10',
                semaine && jour.isoWeekday() === 1 && 'rounded-l-md',
                semaine && jour.isoWeekday() === 7 && 'rounded-r-md',
              )}
            >
              <button
                type="button"
                onClick={() => onChange(jour)}
                aria-current={choisi ? 'date' : undefined}
                aria-label={jour.format('dddd D MMMM YYYY')}
                className={cn(
                  'h-7 w-full cursor-pointer rounded-md font-medium transition-colors',
                  choisi
                    ? 'bg-primary text-primary-foreground'
                    : semaine
                      ? 'text-primary hover:bg-primary/10'
                      : 'text-text-dark hover:bg-muted',
                  horsMois && !choisi && !semaine && 'text-text-light/50',
                  jour.isSame(today, 'day') && !choisi && 'ring-1 ring-primary',
                )}
              >
                {jour.date()}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
