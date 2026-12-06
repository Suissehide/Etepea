import type { Dayjs } from 'dayjs'
import { useMemo } from 'react'

import { styleSoignant } from '../../../libs/color.ts'
import type { FreeInterval } from '../../../libs/slotAvailability.ts'
import type { DaySlotRow } from '../../../libs/utils.ts'
import type { Slot } from '../../../types/slot.ts'
import type { Soignant } from '../../../types/soignant.ts'
import Calendar from '../Calendar/calendar.tsx'
import { evenementsDuDashboard } from '../Calendar/evenementsDuDashboard.ts'

// ponytail: largeur de l'axe des heures de FullCalendar, sans option pour le masquer ; à revoir si sa police change.
const AXE_HEURES = 46

type Colonne = { soignant: Soignant | null; rows: DaySlotRow[] }

const lignes = (rows: DaySlotRow[]) =>
  rows.flatMap((row) => [row, ...(row.subRows ?? [])])

// La journée en colonnes, une par soignant affiché, avec les créneaux du Dashboard.
export default function VueParSoignant({
  jour,
  colonnes,
  slots,
  soignantIDs,
  thematics,
  conflictLabels,
  onOuvrir,
  onReserver,
}: {
  jour: Dayjs
  colonnes: Colonne[]
  slots: Slot[]
  soignantIDs: string[]
  thematics: { id: string; duration?: number | null }[] | undefined
  conflictLabels: Map<string, string[]>
  onOuvrir: (row: DaySlotRow) => void
  onReserver: (row: DaySlotRow) => void
}) {
  const date = jour.format('YYYY-MM-DD')
  const parColonne = useMemo(
    () =>
      colonnes.map(({ soignant, rows }) => {
        const ids = new Set(rows.map((row) => row.slotId))
        return {
          soignant,
          rows: lignes(rows),
          evenements: evenementsDuDashboard(
            slots.filter((slot) => ids.has(slot.id)),
            thematics,
            conflictLabels,
          ),
        }
      }),
    [colonnes, slots, thematics, conflictLabels],
  )

  return (
    <div className="flex-1 min-h-0 overflow-auto rounded-lg border border-border">
      <div className="flex min-w-fit">
        {parColonne.map(({ soignant, rows, evenements }, index) => {
          const ouvrir = (eventId: string) => {
            const id = eventId.replace(/^appointment_/, '')
            const row = rows.find(
              (r) =>
                r.appointmentId === id ||
                r.patients.some((p) => p.appointmentId === id),
            )
            if (row) {
              onOuvrir(row)
            }
          }
          const reserver = (eventId: string, tranche?: FreeInterval) => {
            const slotId = eventId.replace(/^slot_/, '')
            const row =
              rows.find(
                (r) =>
                  r.slotId === slotId &&
                  r.kind === 'free' &&
                  r.startDate === tranche?.start,
              ) ?? rows.find((r) => r.slotId === slotId && !r.kind)
            if (row?.canBook || row?.appointmentId) {
              onReserver(row)
            }
          }
          return (
            <div
              key={soignant?.id ?? 'sans-soignant'}
              className={
                index === 0
                  ? 'flex-1 min-w-64'
                  : 'flex-1 min-w-48 overflow-hidden border-l border-border'
              }
              style={index === 0 ? { flexBasis: AXE_HEURES } : undefined}
            >
              {/* Les colonnes suivantes cachent leur axe des heures, déjà affiché à gauche. */}
              <div
                style={index === 0 ? undefined : { marginLeft: -AXE_HEURES }}
              >
                <Calendar
                  key={date}
                  events={evenements}
                  initialView="timeGridDay"
                  initialDate={date}
                  date={date}
                  saveDates={false}
                  effectifSeul
                  patients
                  overlap={false}
                  showSecondaryTags={false}
                  colonne={{
                    entete: (
                      <Entete soignant={soignant} soignantIDs={soignantIDs} />
                    ),
                  }}
                  handleOpenEvent={ouvrir}
                  handleClickEvent={reserver}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Entete({
  soignant,
  soignantIDs,
}: {
  soignant: Soignant | null
  soignantIDs: string[]
}) {
  return (
    <span className="flex items-center justify-center gap-2 py-1 text-sm font-semibold text-text-dark normal-case">
      <span
        aria-hidden="true"
        className="w-2 h-2 shrink-0 rounded-full bg-text-light"
        style={{
          backgroundColor: soignant
            ? styleSoignant(soignant.id, soignantIDs)?.borderColor
            : undefined,
        }}
      />
      <span className="truncate">{soignant?.name ?? 'Sans soignant'}</span>
    </span>
  )
}
