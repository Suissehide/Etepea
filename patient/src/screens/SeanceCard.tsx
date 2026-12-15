import { ChevronRight, MapPin } from 'lucide-react'

import type { Seance } from '../api'
import { day, time } from '../dates'
import { navigate } from '../router'

export const SeanceSummary = ({ seance }: { seance: Seance }) => (
  <div className="flex flex-col gap-1">
    <p className="font-semibold text-lg">{day(seance.startDate)}</p>
    <p>
      {time(seance.startDate)} à {time(seance.endDate)}
    </p>
    <p>{seance.title}</p>
    {seance.location && (
      <p className="flex items-center gap-1 text-muted-foreground">
        <MapPin aria-hidden size={18} />
        {seance.location}
      </p>
    )}
    {seance.absenceAnnouncedAt && (
      <p className="font-semibold text-warning">Absence signalée</p>
    )}
  </div>
)

export const SeanceLink = ({ seance }: { seance: Seance }) => (
  <a
    className="flex items-center gap-3 rounded-2xl border border-border bg-white p-5 active:bg-muted"
    href={`/seance/${seance.id}`}
    onClick={(e) => {
      e.preventDefault()
      navigate(`/seance/${encodeURIComponent(seance.id)}`)
    }}
  >
    <div className="flex-1">
      <SeanceSummary seance={seance} />
    </div>
    <ChevronRight aria-hidden className="text-muted-foreground" />
  </a>
)
