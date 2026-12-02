import { useStore } from '@tanstack/react-form'
import { useNavigate } from '@tanstack/react-router'
import { FilePlus, Loader2Icon, Stethoscope } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { APPOINTMENT_TYPE_OPTIONS } from '../../../constants/appointment.constant.ts'
import { useAppForm } from '../../../hooks/formConfig.tsx'
import { useCan } from '../../../hooks/useCan.ts'
import { cn, thematicLabelByID } from '../../../libs/utils.ts'
import {
  useAppointmentByIDQuery,
  useAppointmentMutations,
} from '../../../queries/useAppointment.ts'
import { useLocationQueries } from '../../../queries/useLocation.ts'
import { usePatientQueries } from '../../../queries/usePatient.tsx'
import { useSlotMutations } from '../../../queries/useSlot.ts'
import { useThematicQueries } from '../../../queries/useThematic.ts'
import type { UpdateAppointmentParams } from '../../../types/appointment.ts'
import type { Pathway } from '../../../types/pathway.ts'
import type { Soignant } from '../../../types/soignant.ts'
import { Button } from '../../ui/button.tsx'
import { FormField } from '../../ui/formField.tsx'
import { inputVariants } from '../../ui/input.tsx'
import { Label } from '../../ui/label.tsx'
import { MultiSelect } from '../../ui/select.tsx'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '../../ui/sheet.tsx'
import { ConfirmDeleteForm } from '../popup/confirmDeleteForm.tsx'
import { AppointmentPatientRow } from './appointmentPatientRow.tsx'
import { PlageHoraire } from './plageHoraire.tsx'

interface AppointmentSheetProps {
  open: boolean
  setOpen: (openEventId: string) => void
  eventID: string
  soignants?: Soignant[]
  handleDeleteEvent?: (eventID: string) => void
}

const PathwayName = ({ pathway }: { pathway?: Pathway | null }) =>
  pathway ? (
    <div className="flex items-center gap-1.5 text-sm text-text-light">
      <span
        className="size-2.5 rounded-full shrink-0"
        style={{ backgroundColor: pathway.template?.color ?? '#6366f1' }}
      />
      {pathway.template?.name ?? 'Parcours sans modèle'}
    </div>
  ) : null

// Ajout de patients sous la liste : la sélection, puis le bouton (Entrée valide aussi la
// sélection dans la liste). Grisés, avec l'explication, quand le créneau est complet.
function AddPatients({
  options,
  selected,
  onSelect,
  remaining,
  onAdd,
}: {
  options: { value: string; label: string }[]
  selected: string[]
  onSelect: (ids: string[]) => void
  remaining: number
  onAdd: () => void
}) {
  const full = remaining === 0
  return (
    <div className="shrink-0 border-t border-border pt-2.5 mt-1 flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <Label htmlFor="patient-selection" className="sr-only">
            Ajouter des patients
          </Label>
          <MultiSelect
            options={options}
            value={selected}
            onChange={onSelect}
            placeholder="Sélectionner un ou plusieurs patients"
            maxSelected={remaining}
            disabled={full}
          />
        </div>
        <Button
          type="button"
          variant="default"
          disabled={full || selected.length === 0}
          onClick={onAdd}
        >
          Ajouter
        </Button>
      </div>
      {full && (
        <p className="text-xs text-destructive-foreground">
          Capacité atteinte : retirez un patient pour en ajouter un.
        </p>
      )}
    </div>
  )
}

export default function AppointmentSheet({
  open,
  setOpen,
  eventID: requestedID,
  soignants: requestedSoignants = [],
}: AppointmentSheetProps) {
  const navigate = useNavigate()
  // Garde le dernier rendez-vous affiché pendant l'animation de fermeture.
  const [shown, setShown] = useState({
    eventID: requestedID,
    soignants: requestedSoignants,
  })
  if (open && requestedID !== shown.eventID) {
    setShown({ eventID: requestedID, soignants: requestedSoignants })
  }
  const { eventID, soignants } = shown

  const { isPending, appointment, refetch, isError } = useAppointmentByIDQuery(
    eventID,
    {
      enabled: false,
    },
  )
  const { updateAppointment, deleteAppointment } = useAppointmentMutations()
  const canWrite = useCan('appointment:write')
  const { updateSlot } = useSlotMutations()
  const { thematics } = useThematicQueries()
  const { locations } = useLocationQueries()
  const locationOptions = useMemo(
    () =>
      [...(locations ?? [])]
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
        .map((l) => ({ value: l.id, label: l.name })),
    [locations],
  )
  const patients = usePatientQueries().patients

  const [selectedPatients, setSelectedPatients] = useState<string[]>([])
  const [expandedSections, setExpandedSections] = useState<
    Record<number, boolean>
  >({})
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  // Rendez-vous dont le formulaire est rempli : avant, ses valeurs par défaut
  // (une ligne patient vide) s'afficheraient le temps du chargement.
  const [loadedID, setLoadedID] = useState('')

  const form = useAppForm({
    defaultValues: {
      thematicId: '',
      type: '',
      locationID: '',
      appointmentPatients: [
        {
          accompanying: '',
          status: '',
          rejectionReason: '',
          transmissionNotes: '',
          convocationSent: false,
          patientID: '',
        },
      ],
    },
    onSubmit: ({ value }) => {
      if (!appointment?.id) {
        return
      }

      const updateAppointmentData: UpdateAppointmentParams = {
        id: appointment.id,
        thematicId: value.thematicId,
        type: value.type || null,
        appointmentPatients: value.appointmentPatients,
      }

      updateAppointment.mutate(updateAppointmentData)
      // La salle appartient au créneau : la changer ici la change pour tout le créneau.
      const slotTemplate = appointment.slot?.slotTemplate
      if (
        slotTemplate &&
        value.locationID !== (slotTemplate.locationID ?? '')
      ) {
        updateSlot.mutate({
          id: appointment.slot.id,
          slotTemplate: {
            id: slotTemplate.id,
            locationID: value.locationID || null,
          },
        })
      }
      setOpen('')
    },
  })

  const selectedPatientIDs = useStore(
    form.store,
    (state) =>
      state.values.appointmentPatients?.map((ap) => ap.patientID) ?? [],
  )
  const patientOptions =
    patients
      ?.filter((patient) => !selectedPatientIDs.includes(patient.id))
      .map((patient) => ({
        value: patient.id,
        label: `${patient.lastName} ${patient.firstName}`,
        sortKey: `${patient.lastName} ${patient.firstName}`,
      }))
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey, 'fr'))
      .map(({ value, label }) => ({ value, label })) ?? []

  const handleDelete = () => {
    if (appointment) {
      deleteAppointment.mutate(appointment.id)
      setOpen('')
    }
  }

  const handleRedirectToPatient = async (patientID?: string) => {
    await navigate({ to: `/patient/${patientID}` })
  }

  useEffect(() => {
    if (open) {
      refetch()
        .then(({ data }) => {
          if (data) {
            form.reset(
              {
                thematicId: data.thematicId ?? '',
                type: data.type ?? '',
                locationID: data.slot?.slotTemplate?.locationID ?? '',
                appointmentPatients:
                  data.appointmentPatients?.map((ap) => ({
                    id: ap.id ?? '',
                    accompanying: ap.accompanying ?? '',
                    status: ap.status ?? '',
                    rejectionReason: ap.rejectionReason ?? '',
                    transmissionNotes: ap.transmissionNotes ?? '',
                    convocationSent: ap.convocationSent ?? false,
                    patientID: ap.patient.id,
                  })) ?? [],
              },
              { keepDefaultValues: true },
            )
            setLoadedID(eventID)
          }
        })
        .catch(() => {
          setOpen('')
        })
    }
  }, [open, form, refetch, setOpen, eventID])

  const isIndividual = appointment?.slot?.slotTemplate?.isIndividual ?? true
  const capacity = isIndividual
    ? 1
    : (appointment?.slot?.slotTemplate?.capacity ?? 1)
  const currentPatientCount = selectedPatientIDs.length
  const isAtCapacity = currentPatientCount >= capacity

  const thematicOptions = useMemo(() => {
    const map = new Map<string, { value: string; label: string }>()
    for (const soignant of soignants) {
      for (const t of thematics?.filter(
        (t) => !t.internal && t.soignants.some((ss) => ss.id === soignant.id),
      ) ?? []) {
        map.set(t.id, { value: t.id, label: t.name })
      }
    }
    // La thématique actuelle reste proposée même si aucun soignant du créneau n'y est relié.
    const currentID = appointment?.thematicId
    if (currentID && !map.has(currentID)) {
      const label =
        thematics?.find((t) => t.id === currentID)?.name ??
        appointment?.thematic
      if (label) {
        map.set(currentID, { value: currentID, label })
      }
    }
    return [...map.values()].sort((a, b) =>
      a.label.localeCompare(b.label, 'fr'),
    )
  }, [soignants, thematics, appointment])

  return (
    <Sheet
      open={open && !isError}
      onOpenChange={(isOpen) => setOpen(isOpen ? eventID : '')}
    >
      <SheetContent className="flex flex-col h-full">
        <SheetHeader className="flex flex-row justify-between items-center">
          <div className="flex items-center gap-6">
            <div className="pl-2 relative flex justify-center items-center before:z-[-1] before:absolute before:bg-primary/30 before:rounded-full before:w-6.5 before:h-6.5 after:z-[-1] after:absolute after:bg-primary/10 after:rounded-full after:w-9.5 after:h-9.5">
              <FilePlus
                fill="#2563eb"
                strokeWidth={1}
                className="h-4 w-4 text-card z-1"
              />
            </div>
            <div>
              <SheetTitle className="mb-[-4px]">Rendez-vous</SheetTitle>
              <PlageHoraire
                start={appointment?.startDate}
                end={appointment?.endDate}
              />
              {/* Soignants et parcours sur une même ligne, qui passe à la ligne si elle déborde. */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-sm">
                <span className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Stethoscope className="size-4 shrink-0 text-primary" />
                  {soignants.length > 0
                    ? soignants.map((s) => s.name).join(', ')
                    : 'Aucun soignant associé'}
                </span>
                {appointment?.slot?.pathway && (
                  <>
                    <span aria-hidden="true" className="text-border-dark">
                      ·
                    </span>
                    <PathwayName pathway={appointment.slot.pathway} />
                  </>
                )}
              </div>
            </div>
          </div>
        </SheetHeader>

        <div className="flex-1 flex flex-col min-h-0">
          {isPending || loadedID !== eventID ? (
            <div className="flex-1 flex justify-center items-center">
              <Loader2Icon className="size-10 animate-spin text-foreground" />
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                await form.validate('submit')
                await form.handleSubmit()
              }}
              className="w-full flex-1 flex flex-col min-h-0 gap-2 px-4"
            >
              {/* Sans appointment:write, le rendez-vous se lit sans se modifier. */}
              <fieldset disabled={!canWrite} className="contents">
                <div className="grid grid-cols-2 items-start gap-3">
                  <FormField>
                    <Label>Thématique</Label>
                    {/* Un input tronquerait une thématique longue : ce bloc passe à la ligne. */}
                    <div
                      className={cn(
                        inputVariants(),
                        'h-auto min-h-9 py-2 opacity-50 cursor-not-allowed',
                      )}
                    >
                      {thematicLabelByID(
                        thematics,
                        appointment?.slot?.slotTemplate?.thematicId,
                        appointment?.slot?.slotTemplate?.thematic,
                      ) ?? 'Aucune thématique'}
                    </div>
                  </FormField>
                  <form.AppField name="thematicId">
                    {(field) => (
                      <field.Select
                        options={thematicOptions}
                        label="Sous-thématique"
                        wrap
                        disabled={thematicOptions.length === 0}
                        placeholder={
                          thematicOptions.length === 0
                            ? 'Aucune sous-thématique associée'
                            : ''
                        }
                      />
                    )}
                  </form.AppField>
                </div>

                <div className="grid grid-cols-2 items-start gap-3">
                  <form.AppField name="type">
                    {(field) => (
                      <field.Select
                        options={APPOINTMENT_TYPE_OPTIONS}
                        label="Type"
                        placeholder="Non renseigné"
                      />
                    )}
                  </form.AppField>

                  <form.AppField name="locationID">
                    {(field) => (
                      <field.Select
                        options={locationOptions}
                        label="Salle"
                        placeholder="Aucune salle associée"
                      />
                    )}
                  </form.AppField>
                </div>
              </fieldset>
              <div className="mt-1 w-full border-t border-border"></div>

              <form.Field
                name="appointmentPatients"
                mode="array"
                validators={{
                  onSubmit: ({ value }) => {
                    if (isIndividual && value.length > 1) {
                      return 'Un seul patient autorisé pour un créneau individuel'
                    }
                    if (!isIndividual && value.length > capacity) {
                      return `Maximum ${capacity} patient${capacity > 1 ? 's' : ''} pour ce créneau`
                    }
                    return undefined
                  },
                }}
              >
                {(field) => (
                  <div className="flex-1 flex flex-col min-h-0">
                    <div className="flex items-center gap-2 mt-2 mb-1 shrink-0">
                      <span className="text-sm font-bold text-text-dark">
                        Patients
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2 text-xs font-semibold',
                          isAtCapacity
                            ? 'bg-red-100 text-red-800'
                            : 'bg-muted text-text-light',
                        )}
                      >
                        {currentPatientCount}/{capacity}
                        {isAtCapacity && ' · complet'}
                      </span>
                    </div>
                    <div className="flex-1 min-h-0 overflow-y-auto">
                      {field.state.value.map((appointmentPatient, index) => {
                        // Le rendez-vous porte déjà ses patients ; la liste complète,
                        // chargée à part, ne sert qu'aux patients tout juste ajoutés.
                        const patientData =
                          appointment?.appointmentPatients?.find(
                            (ap) =>
                              ap.patient.id === appointmentPatient.patientID,
                          )?.patient ??
                          patients?.find(
                            (p) => p.id === appointmentPatient.patientID,
                          )
                        return (
                          <AppointmentPatientRow
                            key={appointmentPatient.patientID}
                            index={index}
                            value={appointmentPatient}
                            lastName={patientData?.lastName}
                            firstName={patientData?.firstName}
                            canWrite={canWrite}
                            expanded={expandedSections[index] ?? false}
                            onToggle={() =>
                              setExpandedSections((prev) => ({
                                ...prev,
                                [index]: !prev[index],
                              }))
                            }
                            onChange={(patch) =>
                              field.replaceValue(index, {
                                ...appointmentPatient,
                                ...patch,
                              })
                            }
                            onOpenPatient={() =>
                              handleRedirectToPatient(patientData?.id)
                            }
                            onRemove={() => field.removeValue(index)}
                          />
                        )
                      })}
                    </div>
                    {canWrite && (
                      <AddPatients
                        options={patientOptions}
                        selected={selectedPatients}
                        onSelect={setSelectedPatients}
                        remaining={Math.max(0, capacity - currentPatientCount)}
                        onAdd={() => {
                          for (const patientID of selectedPatients) {
                            field.pushValue({
                              accompanying: '',
                              status: '',
                              rejectionReason: '',
                              transmissionNotes: '',
                              convocationSent: false,
                              patientID,
                            })
                          }
                          setSelectedPatients([])
                        }}
                      />
                    )}
                  </div>
                )}
              </form.Field>
            </form>
          )}
        </div>

        {canWrite && !isPending && loadedID === eventID && (
          <div className="shrink-0">
            <div className="w-full border-t border-border-dark"></div>

            <div className="px-4 py-4 flex justify-between gap-4">
              <div>
                <Button
                  variant="destructive"
                  onClick={() => setShowDeleteConfirm(true)}
                >
                  Supprimer
                </Button>
              </div>
              <div className="flex gap-4">
                <Button
                  variant="default"
                  onClick={() => form.handleSubmit()}
                  isLoading={updateAppointment.isPending}
                >
                  Mettre à jour
                </Button>
                <Button variant="outline" onClick={() => setOpen('')}>
                  Annuler
                </Button>
              </div>
            </div>
          </div>
        )}
      </SheetContent>
      <ConfirmDeleteForm
        open={showDeleteConfirm}
        setOpen={setShowDeleteConfirm}
        onConfirm={() => {
          handleDelete()
          setShowDeleteConfirm(false)
        }}
        loading={deleteAppointment.isPending}
        title="Supprimer le rendez-vous"
        description="Voulez-vous vraiment supprimer ce rendez-vous ? Cette action est irréversible."
      />
    </Sheet>
  )
}
