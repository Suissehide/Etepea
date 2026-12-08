import { useStore } from '@tanstack/react-form'
import dayjs from 'dayjs'
import { Check, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { APPOINTMENT_TYPE_OPTIONS } from '../../../constants/appointment.constant.ts'
import { useAppForm } from '../../../hooks/formConfig.tsx'
import { useCan } from '../../../hooks/useCan.ts'
import {
  appointmentRange,
  clampTime,
  getTrancheChoice,
  isRangeFree,
  MIN_APPOINTMENT_MINUTES,
  maxDurationUntil,
  trancheWithin,
} from '../../../libs/slotAvailability.ts'
import {
  generateDurationOptions,
  thematicLabelByID,
} from '../../../libs/utils.ts'
import { usePatientQueries } from '../../../queries/usePatient.tsx'
import { useSlotByIDQuery, useSlotMutations } from '../../../queries/useSlot.ts'
import {
  useSubThematicOptions,
  useSubThematicQueries,
} from '../../../queries/useSubThematic.ts'
import { useThematicQueries } from '../../../queries/useThematic.ts'
import type { CreateAppointmentParams } from '../../../types/appointment.ts'
import type { Slot } from '../../../types/slot.ts'
import type { Soignant } from '../../../types/soignant.ts'
import type { Thematic } from '../../../types/thematic.ts'
import { Button } from '../../ui/button.tsx'
import { FieldInfo } from '../../ui/fieldInfo.tsx'
import { FormField } from '../../ui/formField.tsx'
import { Input } from '../../ui/input.tsx'
import { Label } from '../../ui/label.tsx'
import {
  Popup,
  PopupBody,
  PopupContent,
  PopupFooter,
  PopupHeader,
  PopupTitle,
} from '../../ui/popup.tsx'
import { Select, type SelectOption } from '../../ui/select.tsx'
import { AppointmentTimeFields } from '../appointmentDetailsFields.tsx'

interface AddAppointmentFormProps {
  open: boolean
  setOpen: (open: boolean) => void
  startDate: string
  endDate: string
  maxDate: string
  slotID: string
  soignants?: Soignant[]
  type: string
  handleCreateAppointment: (newAppointment: CreateAppointmentParams) => void
  isPending?: boolean
  defaultPatientIDs?: string[]
  // Le rendez-vous reste dans l'intervalle libre cliqué (startDate → maxDate), pas ailleurs dans le créneau.
  strictInterval?: boolean
}

function AddAppointmentForm({
  open,
  setOpen,
  startDate,
  endDate,
  maxDate,
  slotID,
  soignants = [],
  type,
  handleCreateAppointment,
  isPending = false,
  defaultPatientIDs,
  strictInterval = false,
}: AddAppointmentFormProps) {
  // Figé : TanStack Form compare defaultValues à chaque rendu, un « maintenant » recalculé boucle.
  const [today] = useState(() => dayjs.utc())
  const { thematics } = useThematicQueries()
  const { patients } = usePatientQueries()
  const { slot } = useSlotByIDQuery(slotID)
  const { updateSlot } = useSlotMutations()
  // La thématique appartient au créneau : undefined tant qu'on n'y touche pas.
  const [slotThematicId, setSlotThematicId] = useState<string>()
  const thematicId = slotThematicId ?? slot?.slotTemplate?.thematicId ?? ''
  const patientOptions =
    patients
      ?.map((patient) => ({
        value: patient.id,
        label: `${patient.lastName} ${patient.firstName}`,
        sortKey: `${patient.lastName} ${patient.firstName}`,
      }))
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey, 'fr'))
      .map(({ value, label }) => ({ value, label })) ?? []

  const form = useAppForm({
    defaultValues: {
      startTime: startDate ? dayjs.utc(startDate) : today,
      duration:
        startDate && endDate
          ? dayjs.utc(endDate).diff(dayjs.utc(startDate), 'minute').toString()
          : '',
      subThematicId: '',
      type: '',
      patientIDs: (defaultPatientIDs ?? []) as string[],
    },
    onSubmit: ({ value }) => {
      const newAppointment: CreateAppointmentParams = {
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        slotID,
        subThematicId: value.subThematicId,
        type: value.type || null,
        patientIDs: value.patientIDs,
      }
      if (slot && slotThematicId !== undefined) {
        // La sous-thématique se vérifie contre la thématique du créneau : celle-ci d'abord.
        updateSlot.mutate(
          {
            id: slot.id,
            slotTemplate: {
              id: slot.slotTemplate.id,
              thematicId: thematicId || null,
            },
          },
          { onSuccess: () => handleCreateAppointment(newAppointment) },
        )
        return
      }
      handleCreateAppointment(newAppointment)
    },
  })

  useEffect(() => {
    if (open) {
      form.reset()
    }
  }, [open, form])

  const thematicOptions = useMemo(() => {
    const map = new Map<string, { value: string; label: string }>()
    for (const soignant of soignants) {
      for (const t of thematics?.filter(
        (t) => !t.internal && t.soignants.some((ss) => ss.id === soignant.id),
      ) ?? []) {
        map.set(t.id, { value: t.id, label: t.name })
      }
    }
    return [...map.values()].sort((a, b) =>
      a.label.localeCompare(b.label, 'fr'),
    )
  }, [soignants, thematics])

  const capacity = slot?.slotTemplate.capacity ?? 1

  // Individuel : débuts calés sur des tranches de la durée de la thématique du créneau (MDS-77).
  const startTime = useStore(form.store, (state) => state.values.startTime)
  const subThematicId = useStore(
    form.store,
    (state) => state.values.subThematicId,
  )
  const { subThematics } = useSubThematicQueries()
  const subThematicOptions = useSubThematicOptions(thematicId)
  // La sous-thématique choisie redécoupe les tranches à sa durée.
  const { tranche } = getTrancheChoice(
    slot,
    [
      subThematics?.find((s) => s.id === subThematicId)?.duration,
      thematics?.find((t) => t.id === thematicId)?.duration,
    ],
    startTime,
  )
  // La tranche libre n'est qu'une proposition : dès qu'on touche à l'heure ou à la durée, on garde la saisie.
  // Changer de sous-thématique repropose une tranche de sa durée.
  const [manualFor, setManualFor] = useState<string | null>(null)
  const manual = manualFor === subThematicId
  const duration = useStore(form.store, (state) => state.values.duration)
  const bounds = strictInterval ? { start: startDate, end: maxDate } : undefined
  const proposed = manual ? undefined : trancheWithin(tranche, bounds)
  const { start, end } = appointmentRange(proposed, startTime, duration)
  const minutes = end.diff(start, 'minute')
  const takeOver = () => {
    if (proposed) {
      form.setFieldValue('startTime', start)
      form.setFieldValue('duration', String(minutes))
    }
    setManualFor(subThematicId)
  }
  // Depuis l'heure choisie jusqu'à la fin du créneau (ou de l'intervalle cliqué), jamais au-delà.
  const slotEnd = bounds?.end ?? slot?.endDate ?? maxDate
  const latestStart = dayjs
    .utc(slotEnd)
    .subtract(MIN_APPOINTMENT_MINUTES, 'minute')
  const durationOptions = generateDurationOptions(start.toISOString(), slotEnd)

  return (
    <Popup modal={true} open={open} onOpenChange={setOpen}>
      <PopupContent>
        <PopupHeader>
          <PopupTitle>Nouveau rendez-vous</PopupTitle>
        </PopupHeader>

        <PopupBody>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              await form.validate('submit')
              await form.handleSubmit()
            }}
            className="flex flex-col gap-2 max-w-md"
          >
            <form.Field
              name="startTime"
              validators={{
                onSubmit: () =>
                  slot?.slotTemplate?.isIndividual &&
                  !isRangeFree(slot, start, end)
                    ? 'Plage non disponible'
                    : undefined,
              }}
            >
              {(startTimeField) => (
                <form.Field name="duration">
                  {(durationField) => (
                    <AppointmentTimeFields
                      date={startDate}
                      startTime={start}
                      onStartTimeChange={(picked) => {
                        // MUI garde les minutes en changeant d'heure : on ramène l'heure dans le créneau.
                        const time = clampTime(
                          picked,
                          slot && dayjs.utc(slot.startDate),
                          slot && latestStart,
                        )
                        takeOver()
                        startTimeField.handleChange(time)
                        const room = maxDurationUntil(time, slotEnd)
                        if (room < minutes) {
                          durationField.handleChange(String(room))
                        }
                      }}
                      duration={String(minutes)}
                      onDurationChange={(value) => {
                        takeOver()
                        durationField.handleChange(value)
                      }}
                      durationOptions={durationOptions}
                      minTime={slot && dayjs.utc(slot.startDate)}
                      maxTime={slot && latestStart}
                      disabled={type === 'multiple'}
                      durationFieldId={durationField.name}
                      startTimeInfo={<FieldInfo field={startTimeField} />}
                      durationInfo={<FieldInfo field={durationField} />}
                    />
                  )}
                </form.Field>
              )}
            </form.Field>

            {type === 'multiple' && (
              <div className="text-sm text-text-light mb-0">
                Capacité maximale de ce créneau :{' '}
                <span className="text-text-darkComm">{capacity}</span>
              </div>
            )}

            <FormField>
              <Label>Soignants</Label>
              <Input
                value={
                  soignants.length > 0
                    ? soignants.map((s) => s.name).join(', ')
                    : 'Aucun soignant associé'
                }
                disabled
              />
            </FormField>

            <SlotThematicField
              slot={slot}
              thematics={thematics ?? []}
              thematicOptions={thematicOptions}
              thematicId={thematicId}
              onThematicChange={(value) => {
                setSlotThematicId(value)
                form.setFieldValue('subThematicId', '')
              }}
            />

            <form.AppField name="subThematicId">
              {(field) => (
                <field.Select
                  options={subThematicOptions}
                  label="Sous-thématique"
                  disabled={subThematicOptions.length === 0}
                  placeholder={
                    subThematicOptions.length === 0
                      ? 'Aucune sous-thématique associée'
                      : ''
                  }
                />
              )}
            </form.AppField>

            <form.AppField name="type">
              {(field) => (
                <field.Select
                  options={APPOINTMENT_TYPE_OPTIONS}
                  label="Type"
                  placeholder="Non renseigné"
                />
              )}
            </form.AppField>

            <FormField>
              <Label>Salle</Label>
              <Input
                value={
                  slot?.slotTemplate?.location?.name ?? 'Aucune salle associée'
                }
                disabled
              />
            </FormField>

            <form.AppField
              name="patientIDs"
              validators={{
                onSubmit: ({ value }) => {
                  if (!value.length) {
                    return 'Au moins un patient est requis'
                  }
                  if (type === 'multiple' && value.length > capacity) {
                    return `Maximum ${capacity} patient${capacity > 1 ? 's' : ''} pour ce créneau`
                  }
                  return undefined
                },
              }}
            >
              {(field) => (
                <field.MultiSelect
                  label="Patients"
                  options={patientOptions}
                  placeholder={
                    type === 'individual'
                      ? 'Sélectionner un patient'
                      : 'Sélectionner un ou plusieurs patients'
                  }
                  maxSelected={type === 'individual' ? 1 : capacity}
                  disabled={!!defaultPatientIDs?.length}
                />
              )}
            </form.AppField>
          </form>
        </PopupBody>

        <PopupFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            <X className="w-4 h-4" />
            Annuler
          </Button>
          <Button
            variant="default"
            onClick={() => form.handleSubmit()}
            isLoading={isPending}
          >
            <Check className="w-4 h-4" />
            Ajouter
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}

export default AddAppointmentForm

// Thématique du créneau : la changer ici la change pour tout le créneau.
function SlotThematicField({
  slot,
  thematics,
  thematicOptions,
  thematicId,
  onThematicChange,
}: {
  slot?: Slot
  thematics: Thematic[]
  thematicOptions: SelectOption[]
  thematicId: string
  onThematicChange: (value: string) => void
}) {
  // La thématique se modifie sur le créneau (PATCH /slot) : lecture seule sans planning-slots:update.
  const canEditSlot = useCan('planning-slots:update')
  // La thématique actuelle reste proposée, même si aucun soignant du créneau ne la pratique.
  const currentId = slot?.slotTemplate?.thematicId
  const options =
    currentId && !thematicOptions.some((o) => o.value === currentId)
      ? [
          {
            value: currentId,
            label:
              thematicLabelByID(
                thematics,
                currentId,
                slot?.slotTemplate?.thematic,
              ) ?? '',
          },
          ...thematicOptions,
        ]
      : thematicOptions
  // La thématique du créneau garde sa durée, contrairement aux sous-thématiques (MDS-77).
  const labelled = options.map((o) => ({
    ...o,
    label: thematicLabelByID(thematics, String(o.value)) ?? o.label,
  }))
  return (
    <FormField>
      <Label>Thématique</Label>
      <Select
        options={labelled}
        placeholder="Aucune thématique"
        value={thematicId}
        onValueChange={onThematicChange}
        disabled={!canEditSlot}
      />
    </FormField>
  )
}
