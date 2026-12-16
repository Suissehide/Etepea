import { Tag } from '@etepea/ui/tag'
import { MapPin } from 'lucide-react'

import type { Seance } from '../api'
import { hours, shortDay } from '../dates'
import { DateTuile, Lien } from '../ui'

export const seanceUrl = (s: Seance) => `/seance/${encodeURIComponent(s.id)}`

export const SeanceSummary = ({ seance }: { seance: Seance }) => (
  <div className="flex items-start gap-4">
    <DateTuile iso={seance.startDate} />
    <div className="flex min-w-0 flex-col gap-1">
      <p className="font-bold text-base confort:text-[19px] leading-snug">
        {hours(seance)}
      </p>
      <p className="font-semibold">{seance.title}</p>
      {seance.location && (
        <p className="flex items-center gap-1.5 text-text-light">
          <MapPin aria-hidden className="size-[18px] shrink-0" />
          {seance.location}
        </p>
      )}
      {seance.absenceAnnouncedAt && (
        <Tag className="self-start" ton="attention">
          Absence signalée
        </Tag>
      )}
    </div>
  </div>
)

export const SeanceLink = ({ seance }: { seance: Seance }) => (
  <Lien
    className="block rounded-xl border border-border bg-white p-4 transition-colors hover:border-primary/40 active:bg-muted md:p-5"
    to={seanceUrl(seance)}
  >
    <SeanceSummary seance={seance} />
  </Lien>
)

// Ligne compacte : « ven. 11 · 14:00 · Mes médicaments ».
export const SeanceLigne = ({ seance }: { seance: Seance }) => (
  <Lien
    className="flex items-center gap-4 rounded-lg px-2 py-3 hover:bg-muted"
    to={seanceUrl(seance)}
  >
    <span className="w-16 shrink-0 text-[13px] confort:text-[15px] text-text-light">
      {shortDay(seance.startDate)}
    </span>
    <span className="w-14 shrink-0 font-bold">
      {hours(seance).split(' – ')[0]}
    </span>
    <span className="min-w-0 flex-1 truncate">{seance.title}</span>
    {seance.absenceAnnouncedAt && <Tag ton="attention">Absence</Tag>}
  </Lien>
)
