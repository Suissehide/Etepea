import { CaseACocher } from '@etepea/ui/caseACocher'
import { EtatVide } from '@etepea/ui/etatVide'
import { ChevronDown, ChevronRight, MessageSquare, UserX } from 'lucide-react'
import { useState } from 'react'

import { APPOINTMENT_TYPE } from '@/constants/appointment.constant.ts'
import { type InboxAbsence, useInboxMutations } from '@/queries/useInbox.ts'
import { whenLabel } from './inbox.utils.ts'

// Heures stockées en heure de Paris écrite en UTC, dates de naissance sans heure : lire en UTC.
const utc = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleString('fr-FR', { timeZone: 'UTC', ...opts })

// Une absence annoncée par le patient : cochée quand la place est réattribuée ou le patient rappelé.
export function AbsenceRow({
  absence: a,
  showService,
  done,
  onToggle,
}: {
  absence: InboxAbsence
  showService: boolean
  done: boolean
  onToggle?: () => void
}) {
  const name = `${a.patient.lastName.toUpperCase()} ${a.patient.firstName}`
  const thematic = [
    a.appointment.slot.thematic?.name,
    a.appointment.subThematic?.name,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div
      className="flex gap-3 border-muted border-b bg-white px-[18px] py-3"
      data-absence={a.id}
    >
      <CaseACocher
        aria-label={`Absence de ${name} traitée`}
        className="mt-0.5"
        coche={done}
        disabled={!onToggle}
        onChange={onToggle}
      />
      <div
        className={`min-w-0 flex-1 text-sm ${done ? 'text-[#94a3b8] line-through' : 'text-foreground'}`}
      >
        <p>
          <span className="font-semibold">{name}</span>
          {a.patient.birthDate && (
            <span className="text-text-light">
              {' '}
              · né(e) le{' '}
              {utc(a.patient.birthDate, {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              })}
            </span>
          )}
        </p>
        <p className="mt-0.5">
          {utc(a.appointment.startDate, {
            weekday: 'short',
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          })}
          {thematic && ` · ${thematic}`}
          {a.appointment.type && ` · ${APPOINTMENT_TYPE[a.appointment.type]}`}
        </p>
        <p className="mt-1 flex items-center gap-1 text-text-light text-xs">
          {a.absenceNote ? (
            <>
              <MessageSquare aria-hidden className="size-3 shrink-0" />
              {`« ${a.absenceNote} »`}
            </>
          ) : (
            <>
              <UserX aria-hidden className="size-3 shrink-0" />
              Sans motif
            </>
          )}
          {` · ${whenLabel(a.absenceAnnouncedAt)}`}
          {showService ? ` · ${a.service.name}` : ''}
        </p>
      </div>
    </div>
  )
}

// Onglet « Absences » : à traiter d'abord, traitées repliées en dessous.
export function AbsencesList({
  absences,
  showService,
}: {
  absences: InboxAbsence[]
  showService: boolean
}) {
  const { setAbsenceHandled } = useInboxMutations()
  const [pending, setPending] = useState<Record<string, boolean>>({})
  const [showDone, setShowDone] = useState(false)
  const isDone = (a: InboxAbsence) =>
    pending[a.id] ?? a.absenceHandledAt !== null
  const toggle = (a: InboxAbsence) => {
    const next = !isDone(a)
    setPending((p) => ({ ...p, [a.id]: next }))
    setAbsenceHandled.mutate(
      { a, handled: next },
      { onSettled: () => setPending(({ [a.id]: _, ...rest }) => rest) },
    )
  }
  const row = (a: InboxAbsence) => (
    <AbsenceRow
      absence={a}
      done={isDone(a)}
      key={a.id}
      onToggle={a.service.canWriteConvocations ? () => toggle(a) : undefined}
      showService={showService}
    />
  )
  const open = absences.filter((a) => !isDone(a))
  const done = absences.filter(isDone)
  return (
    <div className="flex-1 overflow-y-auto">
      {open.length === 0 ? (
        <EtatVide className="px-[18px]">Aucune absence à traiter</EtatVide>
      ) : (
        open.map(row)
      )}
      {done.length > 0 && (
        <>
          <button
            className="flex w-full cursor-pointer items-center gap-1 px-[18px] py-2.5 font-semibold text-[13px] text-text-light"
            onClick={() => setShowDone(!showDone)}
            type="button"
          >
            {showDone ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
            Traitées · {done.length}
          </button>
          {showDone && done.map(row)}
        </>
      )}
    </div>
  )
}
