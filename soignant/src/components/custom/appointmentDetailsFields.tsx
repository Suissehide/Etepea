import { FormField } from '@etepea/ui/formField'
import { Select, type SelectOption } from '@etepea/ui/select'
import dayjs, { type Dayjs } from 'dayjs'
import type { ReactNode } from 'react'

import { TimePicker } from '../ui/timePicker.tsx'

interface AppointmentTimeFieldsProps {
  /** Date ISO du créneau, affichée en toutes lettres. */
  date: string
  /** Masque la date quand le contexte l'affiche déjà ailleurs. */
  showDate?: boolean
  startTime: Dayjs
  onStartTimeChange: (value: Dayjs) => void
  duration: string
  onDurationChange: (value: string) => void
  durationOptions: SelectOption[]
  disabled?: boolean
  durationDisabled?: boolean
  durationFieldId?: string
  startTimeInfo?: ReactNode
  durationInfo?: ReactNode
  /** Borne inférieure du TimePicker — restreint le choix à un intervalle libre. */
  minTime?: Dayjs
  /** Borne supérieure du TimePicker — restreint le choix à un intervalle libre. */
  maxTime?: Dayjs
}

export function AppointmentTimeFields({
  date,
  showDate = true,
  startTime,
  onStartTimeChange,
  duration,
  onDurationChange,
  durationOptions,
  disabled = false,
  durationDisabled = false,
  durationFieldId,
  startTimeInfo,
  durationInfo,
  minTime,
  maxTime,
}: AppointmentTimeFieldsProps) {
  return (
    <div className="flex flex-wrap gap-2 items-center">
      {showDate && (
        <div className="text-sm font-medium">
          {dayjs
            .utc(date)
            .format('dddd D MMMM')
            .replace(/^./, (c) => c.toUpperCase())}
        </div>
      )}

      <FormField className="flex-row items-center gap-2">
        <div className="text-sm text-text-light font-medium mb-0">à</div>
        <div>
          <TimePicker
            value={startTime}
            onChange={(time) => onStartTimeChange(time ?? dayjs.utc())}
            disabled={disabled}
            minTime={minTime}
            maxTime={maxTime}
          />
          {startTimeInfo}
        </div>
      </FormField>

      <FormField className="flex-row items-center gap-2">
        <div className="text-sm text-text-light font-medium mb-0">pendant</div>
        <div>
          <Select
            id={durationFieldId}
            options={durationOptions}
            value={duration}
            onValueChange={onDurationChange}
            disabled={disabled || durationDisabled}
            clearable={false}
          />
          {durationInfo}
        </div>
      </FormField>
    </div>
  )
}
