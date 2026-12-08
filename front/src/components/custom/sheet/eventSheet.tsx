import dayjs from 'dayjs'
import { ChevronDown, FilePlus, Loader2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useAppForm } from '../../../hooks/formConfig.tsx'
import { useCan } from '../../../hooks/useCan.ts'
import { combineDateAndTime } from '../../../libs/utils.ts'
import { usePathwayMutations } from '../../../queries/usePathway.ts'
import { useSlotByIDQuery, useSlotMutations } from '../../../queries/useSlot.ts'
import { useSoignantQueries } from '../../../queries/useSoignant.ts'
import type { UpdateSlotParams } from '../../../types/slot.ts'
import { Button } from '../../ui/button.tsx'
import { DatePicker } from '../../ui/datePicker.tsx'
import {
  PopoverContent,
  PopoverMenuItem,
  PopoverRoot,
  PopoverTrigger,
} from '../../ui/popover.tsx'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '../../ui/sheet.tsx'
import { TimePicker } from '../../ui/timePicker.tsx'
import { ConfirmDeleteForm } from '../popup/confirmDeleteForm.tsx'
import { EventFormFields } from './form/EventFormFields.tsx'
import { eventFormOpts } from './form/eventFormOpts.ts'
import { PlageHoraire } from './plageHoraire.tsx'

interface EventSheetProps {
  open: boolean
  setOpen: (openEventId: string) => void
  eventID: string
  handleDeleteEvent?: (eventID: string) => void
}

export default function EventSheet({
  open,
  setOpen,
  eventID,
  handleDeleteEvent,
}: EventSheetProps) {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [showDeletePathwayConfirm, setShowDeletePathwayConfirm] =
    useState(false)

  useSoignantQueries()
  const { isPending, slot, refetch } = useSlotByIDQuery(eventID, {
    enabled: false,
  })
  const { updateSlot } = useSlotMutations()
  const { deletePathway } = usePathwayMutations()

  const canUpdate = useCan('planning-slots:update')
  const canDelete = useCan('planning-slots:delete')
  const canDeletePathway = useCan('planning-pathways:write')
  const hasPathway = !!slot?.pathway?.id && canDeletePathway

  // Hors du formulaire : EventFormFields est partagé avec les modèles, qui n'ont pas de date.
  const [day, setDay] = useState(() => dayjs.utc())
  const [startTime, setStartTime] = useState(() => dayjs.utc())
  const [endTime, setEndTime] = useState(() => dayjs.utc())
  const endBeforeStart = endTime.format('HH:mm') <= startTime.format('HH:mm')

  const form = useAppForm({
    ...eventFormOpts,
    defaultValues: {
      soignantIDs: slot?.slotTemplate?.soignants?.map((s) => s.id) ?? [],
      thematicId: slot?.slotTemplate?.thematicId ?? '',
      locationID: slot?.slotTemplate?.locationID ?? '',
      isIndividual: slot?.slotTemplate?.isIndividual ?? false,
      capacity: slot?.slotTemplate?.capacity ?? 1,
      color: slot?.slotTemplate?.color ?? '',
      description: slot?.slotTemplate?.description ?? '',
    },
    onSubmit: ({ value }) => {
      if (!slot?.id || endBeforeStart) {
        return
      }

      const startDate = combineDateAndTime(
        day.toISOString(),
        startTime.toISOString(),
      ).toISOString()
      const endDate = combineDateAndTime(
        day.toISOString(),
        endTime.toISOString(),
      ).toISOString()

      const updatedSlotData = {
        id: slot.id,
        startDate,
        endDate,
        slotTemplate: {
          id: slot.slotTemplate?.id,
          startTime: startDate,
          endTime: endDate,
          thematicId: value.thematicId,
          locationID: value.locationID || null,
          description: value.description,
          isIndividual: value.isIndividual,
          capacity: Number(value.capacity),
          soignantIDs: value.soignantIDs,
          color: value.color,
        },
      } satisfies UpdateSlotParams

      updateSlot.mutate(updatedSlotData, {
        onSuccess: () => {
          setOpen('')
        },
      })
    },
  })

  const handleDeleteSlot = () => {
    if (slot) {
      handleDeleteEvent?.(slot.id)
      setOpen('')
    }
  }

  const handleDeleteAllSlots = () => {
    if (slot?.pathway?.id) {
      deletePathway.mutate(slot.pathway.id)
      setOpen('')
    }
  }

  const { reset } = form

  useEffect(() => {
    if (open) {
      void refetch()
    }
  }, [open, refetch])

  useEffect(() => {
    if (!slot || !open) {
      return
    }

    setDay(dayjs.utc(slot.startDate))
    setStartTime(dayjs.utc(slot.startDate))
    setEndTime(dayjs.utc(slot.endDate))
    reset(
      {
        soignantIDs: slot.slotTemplate?.soignants?.map((s) => s.id) ?? [],
        thematicId: slot.slotTemplate?.thematicId ?? '',
        locationID: slot.slotTemplate?.locationID ?? '',
        isIndividual: slot.slotTemplate?.isIndividual ?? false,
        capacity: slot.slotTemplate?.capacity ?? 1,
        description: slot.slotTemplate?.description ?? '',
        color: slot.slotTemplate?.color ?? '',
      },
      { keepDefaultValues: true },
    )
  }, [slot, open, reset])

  return (
    <Sheet
      open={open}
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
              <SheetTitle className="mb-[-4px]">Créneau</SheetTitle>
              <PlageHoraire start={slot?.startDate} end={slot?.endDate} />
            </div>
          </div>
        </SheetHeader>

        <div className="flex-1 flex flex-col min-h-0">
          {isPending ? (
            <div className="flex-1 flex justify-center items-center">
              <Loader2Icon className="size-10 animate-spin text-foreground" />
            </div>
          ) : (
            <>
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  await form.handleSubmit()
                }}
                className="w-full flex-1 flex flex-col min-h-0 gap-2 px-4"
              >
                <div className="flex flex-wrap gap-2 items-center text-sm text-text-light font-medium">
                  Le
                  <DatePicker
                    value={day}
                    onChange={(date) => date && setDay(date)}
                  />
                  de
                  <div>
                    <TimePicker
                      value={startTime}
                      onChange={(time) => time && setStartTime(time)}
                    />
                  </div>
                  à
                  <div>
                    <TimePicker
                      value={endTime}
                      onChange={(time) => time && setEndTime(time)}
                    />
                  </div>
                </div>
                {endBeforeStart && (
                  <p className="text-sm text-destructive">
                    L'heure de fin doit suivre l'heure de début.
                  </p>
                )}
                <EventFormFields form={form} />
              </form>

              <div className="w-full border-t border-border-dark"></div>

              <div className="px-4 py-4 flex justify-between gap-4 shrink-0">
                <DeleteButtons
                  canDelete={canDelete}
                  withPathway={!!hasPathway}
                  onDelete={() => setShowDeleteConfirm(true)}
                  onDeletePathway={() => setShowDeletePathwayConfirm(true)}
                />

                <div className="flex gap-4">
                  {canUpdate && (
                    <Button
                      variant="default"
                      onClick={() => form.handleSubmit()}
                      isLoading={updateSlot.isPending}
                    >
                      Mettre à jour
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => setOpen('')}>
                    Annuler
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </SheetContent>
      <ConfirmDeleteForm
        open={showDeleteConfirm}
        setOpen={setShowDeleteConfirm}
        onConfirm={() => {
          handleDeleteSlot()
          setShowDeleteConfirm(false)
        }}
        title="Supprimer le créneau"
        description="Voulez-vous vraiment supprimer ce créneau ? Un administrateur pourra le restaurer."
      />
      <ConfirmDeleteForm
        open={showDeletePathwayConfirm}
        setOpen={setShowDeletePathwayConfirm}
        onConfirm={() => {
          handleDeleteAllSlots()
          setShowDeletePathwayConfirm(false)
        }}
        loading={deletePathway.isPending}
        title="Supprimer tout le parcours"
        description="Voulez-vous vraiment supprimer tous les créneaux de ce parcours ? Un administrateur pourra les restaurer."
      />
    </Sheet>
  )
}

// « Supprimer » le créneau et, s'il vient d'un parcours, « Supprimer tout le parcours ».
function DeleteButtons({
  canDelete,
  withPathway,
  onDelete,
  onDeletePathway,
}: {
  canDelete: boolean
  withPathway: boolean
  onDelete: () => void
  onDeletePathway: () => void
}) {
  return (
    <div className="flex">
      {canDelete && (
        <Button
          variant="destructive"
          onClick={onDelete}
          className={withPathway ? 'rounded-r-none' : ''}
        >
          Supprimer
        </Button>
      )}
      {withPathway && (
        <PopoverRoot>
          <PopoverTrigger asChild>
            <Button
              variant="destructive"
              className={
                canDelete
                  ? 'border-l-1 border-destructive-foreground pl-0 pr-2.5 rounded-l-none'
                  : 'pl-0 pr-2.5'
              }
            >
              <ChevronDown className="ml-2 h-4 w-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="z-1000">
            <PopoverMenuItem variant="destructive" onClick={onDeletePathway}>
              Supprimer tout le parcours
            </PopoverMenuItem>
          </PopoverContent>
        </PopoverRoot>
      )}
    </div>
  )
}
