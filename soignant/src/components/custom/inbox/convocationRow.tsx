import { Button } from '@etepea/ui/button'
import { cn } from '@etepea/ui/cn'
import { Link } from '@tanstack/react-router'
import { Mail } from 'lucide-react'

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
  onOpen,
}: {
  convocation: InboxConvocation
  showService: boolean
  done: boolean
  onToggle?: () => void
  onOpen: () => void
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
      {/* Même bouton que dans l'agenda. */}
      <Button
        type="button"
        variant="icon"
        size="icon-sm"
        aria-label={`Convocation envoyée à ${name}`}
        aria-pressed={done}
        title={done ? 'Convocation envoyée' : 'Convocation non envoyée'}
        disabled={!onToggle}
        onClick={onToggle}
        className={cn(
          'mt-0.5 shrink-0 h-5 w-5 p-0.5 disabled:opacity-100 disabled:cursor-default',
          done && 'bg-primary hover:bg-primary/90 disabled:hover:bg-primary',
        )}
      >
        <Mail
          className={cn(
            'w-3.5 h-3.5',
            done ? 'text-white' : 'text-border-dark',
          )}
        />
      </Button>
      <Link
        to="/e/$establishmentId/s/$serviceId/agenda"
        params={{
          establishmentId: c.service.establishmentId,
          serviceId: c.service.serviceId,
        }}
        search={{
          date: c.appointment.startDate.slice(0, 10),
          rdv: c.appointment.id,
        }}
        onClick={onOpen}
        className={`flex-1 min-w-0 text-sm hover:opacity-80 ${done ? 'line-through text-[#94a3b8]' : 'text-foreground'}`}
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
      </Link>
    </div>
  )
}
