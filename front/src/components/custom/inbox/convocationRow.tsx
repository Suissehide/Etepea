import { Mail } from 'lucide-react'

import { CaseACocher } from '@/components/ui/caseACocher.tsx'
import { APPOINTMENT_TYPE } from '@/constants/appointment.constant.ts'
import type { InboxConvocation } from '@/queries/useInbox.ts'

// Heures stockées en heure de Paris écrite en UTC, dates de naissance sans heure : lire en UTC.
const utc = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleString('fr-FR', { timeZone: 'UTC', ...opts })

export function ConvocationRow({
  convocation: c,
  showService,
  done,
  onToggle,
}: {
  convocation: InboxConvocation
  showService: boolean
  done: boolean
  onToggle?: () => void
}) {
  const name = `${c.patient.lastName.toUpperCase()} ${c.patient.firstName}`
  const thematic = [
    c.appointment.slot.thematic?.name,
    c.appointment.subThematic?.name,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div
      data-convocation={c.id}
      className="flex gap-3 px-[18px] py-3 border-b border-muted bg-white"
    >
      <CaseACocher
        coche={done}
        onChange={onToggle}
        disabled={!onToggle}
        aria-label={`Convocation envoyée à ${name}`}
        className="mt-0.5"
      />
      <div
        className={`flex-1 min-w-0 text-sm ${done ? 'line-through text-[#94a3b8]' : 'text-foreground'}`}
      >
        <p>
          <span className="font-semibold">{name}</span>
          {c.patient.birthDate && (
            <span className="text-text-light">
              {' '}
              · né(e) le{' '}
              {utc(c.patient.birthDate, {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              })}
            </span>
          )}
        </p>
        <p className="mt-0.5">
          {utc(c.appointment.startDate, {
            weekday: 'short',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
          {c.appointment.type && ` · ${APPOINTMENT_TYPE[c.appointment.type]}`}
        </p>
        <p className="text-xs text-text-light mt-1 flex items-center gap-1">
          <Mail className="w-3 h-3 shrink-0" />
          {thematic || 'Sans thématique'}
          {showService ? ` · ${c.service.name}` : ''}
        </p>
      </div>
    </div>
  )
}
