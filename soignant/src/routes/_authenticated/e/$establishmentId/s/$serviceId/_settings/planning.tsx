import { Button } from '@etepea/ui/button'
import { cn } from '@etepea/ui/cn'
import { FiltresRegroupes } from '@etepea/ui/dropdownFilter'
import { PageTitre } from '@etepea/ui/page'
import {
  PopoverAnchor,
  PopoverArrow,
  PopoverClose,
  PopoverContent,
  PopoverRoot,
} from '@etepea/ui/popover'
import { Surtitre } from '@etepea/ui/surtitre'
import { ToggleGroup, ToggleGroupItem } from '@etepea/ui/toggleGroup'
import { useToast } from '@etepea/ui/useToast'
import FullCalendar, {
  type CalendarController,
  type DateSelectInfo,
  type EventDropInfo,
  type EventInput,
  type EventResizeDoneInfo,
  useCalendarController,
} from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/react/daygrid'
import interactionPlugin from '@fullcalendar/react/interaction'
import frLocale from '@fullcalendar/react/locales/fr'
import multiMonthPlugin from '@fullcalendar/react/multimonth'
import breezyTheme from '@fullcalendar/react/themes/breezy'
import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import dayjs from 'dayjs'
import {
  CalendarArrowUp,
  CalendarDays,
  ChevronUp,
  Copy,
  Ellipsis,
  Eye,
  EyeOff,
  FilePen,
  GanttChart,
  History,
  Printer,
  RefreshCw,
  Repeat,
  Route as RouteIcon,
  Send,
  Tags,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import {
  BarreCalendrier,
  SEGMENT,
  SEGMENTS,
} from '@/components/custom/Calendar/barreCalendrier.tsx'
import Calendar, {
  type CalendarEvent,
} from '@/components/custom/Calendar/calendar.tsx'
import {
  BAR_BUTTON,
  MENU_ITEM,
  SelectAllButton,
  SelectionBar,
} from '@/components/custom/Calendar/selectionBar.tsx'
import { useAfficherVerrouillesPlanning } from '@/components/custom/optionsAffichage.tsx'
import LocationFilter, {
  NO_LOCATION_KEY,
} from '@/components/custom/planning/locationFilter.tsx'
import PathwayFilter, {
  NO_PATHWAY_KEY,
} from '@/components/custom/planning/pathwayFilter.tsx'
import PlanningExportModal from '@/components/custom/planning/pdf/planning-export-modal.tsx'
import SoignantFilter from '@/components/custom/planning/soignantFilter.tsx'
import AddSlotForm from '@/components/custom/popup/addSlotForm.tsx'
import {
  BulkThematicForm,
  type ThematicChanges,
} from '@/components/custom/popup/bulkThematicForm.tsx'
import {
  BulkWeekForm,
  type BulkWeekMode,
} from '@/components/custom/popup/bulkWeekForm.tsx'
import { ConfirmDeleteForm } from '@/components/custom/popup/confirmDeleteForm.tsx'
import { CreateForbiddenWeekForm } from '@/components/custom/popup/createForbiddenWeekForm.tsx'
import { DeleteForbiddenWeekForm } from '@/components/custom/popup/deleteForbiddenWeekForm.tsx'
import { EtatParcoursForm } from '@/components/custom/popup/etatParcoursForm.tsx'
import { PlanningCycleForm } from '@/components/custom/popup/planningCycleForm.tsx'
import { RegeneratePathwaysForm } from '@/components/custom/popup/regeneratePathwaysForm.tsx'
import EventSheet from '@/components/custom/sheet/eventSheet.tsx'
import EventTemplateSheet from '@/components/custom/sheet/eventTemplateSheet.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { NO_SOIGNANT_KEY } from '@/constants/soignant.constant.ts'
import { TOAST_SEVERITY } from '@/constants/ui.constant.ts'
import { can, useCan } from '@/hooks/useCan.ts'
import { usePlanningUndo } from '@/hooks/usePlanningUndo.ts'
import { estBrouillon } from '@/libs/brouillon.ts'
import { labelConflicts } from '@/libs/planningConflicts.ts'
import {
  buildCalendarEventsFromSlots,
  buildCalendarEventsFromSlotTemplates,
  buildPathwayEvents,
  slotDesSoignants,
} from '@/libs/utils.ts'
import {
  useForbiddenWeekMutations,
  useForbiddenWeekQueries,
} from '@/queries/useForbiddenWeek.ts'
import { useLocationQueries } from '@/queries/useLocation.ts'
import { usePathwayMutations, usePathwayQueries } from '@/queries/usePathway.ts'
import { usePathwayTemplateQueries } from '@/queries/usePathwayTemplate.ts'
import {
  usePlanningCycleMutations,
  usePlanningCycleQueries,
} from '@/queries/usePlanningCycle.ts'
import {
  useSlotConflictsQuery,
  useSlotMutations,
  useSlotsInRangeQuery,
} from '@/queries/useSlot.ts'
import { useSlotTemplateMutations } from '@/queries/useSlotTemplate.ts'
import { useSoignantQueries } from '@/queries/useSoignant.ts'
import { usePathwayTemplateEditStore } from '@/store/usePathwayTemplateEditStore.ts'
import { usePlanningStore } from '@/store/usePlanningStore.ts'
import {
  recordUndo,
  type UndoSnapshot,
  type UndoStep,
  undoArchiveSlots,
  undoCreateSlot,
  undoCreateTemplate,
  undoDeleteTemplate,
  undoInstantiatePathway,
  undoUpdateSlot,
  undoUpdateTemplate,
} from '@/store/usePlanningUndoStore.ts'
import type {
  CreateSlotParams,
  Slot,
  SlotDateRange,
  UpdateSlotParams,
} from '@/types/slot.ts'
import type {
  SlotTemplate,
  UpdateSlotTemplateParams,
} from '@/types/slotTemplate.ts'
import { PLANNING_EDIT_KEYS } from '@/utils/permissions.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'
import { cycleWeekNumber } from '@/utils/weekCycle.ts'

export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/_settings/planning',
)({
  // L'écran s'ouvre avec une des clés d'édition du planning (`PLANNING_EDIT_KEYS`) ; l'édition
  // des parcours théoriques (volet Parcours) n'est offerte qu'à `pathway-templates:write`.
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, PLANNING_EDIT_KEYS)) {
      throw redirect({
        to: '/e/$establishmentId/s/$serviceId/agenda',
        params,
      })
    }
  },
  // `date` (YYYY-MM-DD) : jour visé par une notification « Planning modifié ».
  validateSearch: (search: Record<string, unknown>): { date?: string } => ({
    date: typeof search.date === 'string' ? search.date : undefined,
  }),
  component: Planning,
})

const buildTemplateDuplicateParams = (
  slotTemplate: SlotTemplate,
  offsetDays: SlotTemplate['offsetDays'],
  templateID: string,
) => ({
  startTime: slotTemplate.startTime,
  endTime: slotTemplate.endTime,
  offsetDays,
  thematicId: slotTemplate.thematicId,
  locationID: slotTemplate.locationID,
  description: slotTemplate.description,
  color: slotTemplate.color,
  isIndividual: slotTemplate.isIndividual,
  capacity: slotTemplate.capacity,
  soignantIDs: slotTemplate.soignants?.map((s) => s.id) ?? [],
  templateID,
})

const slotsLabel = (action: string, count: number) =>
  `${action} ${count > 1 ? 'des créneaux' : 'du créneau'}`

const bulkLabel = (action: 'duplicate' | 'move', count: number) =>
  `${action === 'duplicate' ? 'Duplication' : 'Déplacement'} de ${count} créneau${count > 1 ? 'x' : ''}`

// Lundi de la semaine affichée, à défaut celui de la semaine courante.
const mondayOfViewedWeek = () => {
  const { viewStart } = usePlanningStore.getState()
  return viewStart
    ? dayjs.utc(viewStart).isoWeekday(1)
    : dayjs.utc().isoWeekday(1)
}

// Mode semaines fixes : numéro de la semaine affichée, et nombre de semaines du modèle.
const templateWeekOf = (monday: dayjs.Dayjs, startDate: string) =>
  Math.max(
    1,
    Math.floor(monday.diff(dayjs.utc(startDate).isoWeekday(1), 'day') / 7) + 1,
  )
const templateWeekCount = (slotTemplates: SlotTemplate[] = []) =>
  Math.max(
    1,
    ...slotTemplates.map((t) => Math.floor((t.offsetDays ?? 0) / 7) + 1),
  )

type BulkAction = BulkWeekMode | 'thematic' | 'delete'

// Un créneau et une étape portent les mêmes réglages ; seule la mise à jour diffère.
type SelectedTemplate = {
  slotId?: string
  template: Pick<SlotTemplate, 'id' | 'soignants'>
}

// Les réglages de chaque événement sélectionné, avec l'id du créneau quand c'en est un.
function selectionTemplates(
  eventIds: string[],
  slots: Slot[],
  slotTemplates: SlotTemplate[],
): SelectedTemplate[] {
  return eventIds.flatMap((eventId): SelectedTemplate[] => {
    const id = eventId.replace(/^.*?_/, '')
    const slot = eventId.startsWith('slot_')
      ? slots.find((s) => s.id === id)
      : undefined
    if (slot) {
      return [{ slotId: id, template: slot }]
    }
    const template = slotTemplates.find((t) => t.id === id)
    return template ? [{ template }] : []
  })
}

function Planning() {
  const canEditTemplates = useCan('pathway-templates:write')
  const canCreatePlanningSlot = useCan('planning-slots:create')
  const canUpdatePlanningSlot = useCan('planning-slots:update')
  const canDeletePlanningSlot = useCan('planning-slots:delete')
  const canPlacePathway = useCan('planning-pathways:write')
  const canBlockWeeks = useCan('forbidden-weeks:write')
  // Plage connue seulement une fois le calendrier monté : la page s'affiche
  // d'abord, les créneaux suivent.
  const [visibleRange, setVisibleRange] = useState<SlotDateRange | null>(null)
  const handleRangeChange = useCallback((next: SlotDateRange) => {
    setVisibleRange((prev) =>
      prev && prev.from === next.from && prev.to === next.to ? prev : next,
    )
  }, [])
  // Planning est le seul écran où se voient les parcours en brouillon.
  const { slots, dataUpdatedAt } = useSlotsInRangeQuery(visibleRange, {
    brouillons: true,
  })
  const conflicts = useSlotConflictsQuery(visibleRange, dataUpdatedAt)
  const conflictLabels = useMemo(
    () => labelConflicts(conflicts, slots ?? []),
    [conflicts, slots],
  )
  const { pathways } = usePathwayQueries({ brouillons: true })
  const { pathwayTemplates } = usePathwayTemplateQueries({ brouillons: true })
  const { createSlot, updateSlot, archiveSlots } = useSlotMutations()
  const { instantiatePathway, deletePathway } = usePathwayMutations()
  const { toast } = useToast()
  const controleurAnnee = useCalendarController()
  const { createSlotTemplate, updateSlotTemplate, deleteSlotTemplate } =
    useSlotTemplateMutations()
  const { forbiddenWeeks } = useForbiddenWeekQueries()
  const { createForbiddenWeek, deleteForbiddenWeek } =
    useForbiddenWeekMutations()

  const [exportOpen, setExportOpen] = useState(false)
  const [etatParcoursOpen, setEtatParcoursOpen] = useState(false)
  const [cycleOpen, setCycleOpen] = useState(false)
  const { planningCycle } = usePlanningCycleQueries()
  const { savePlanningCycle, resetPlanningCycle } = usePlanningCycleMutations()
  const [regenerateOpen, setRegenerateOpen] = useState(false)

  const [createForbiddenWeekDate, setCreateForbiddenWeekDate] = useState<
    string | null
  >(null)
  const [deleteForbiddenWeekTarget, setDeleteForbiddenWeekTarget] = useState<{
    id: string
    startOfWeek: string
  } | null>(null)
  const editMode = usePathwayTemplateEditStore((state) => state.editMode)
  // En mode édition, les créneaux sont ceux d'un parcours théorique : `pathway-templates:write`.
  const canCreateSlot = editMode ? canEditTemplates : canCreatePlanningSlot
  const canUpdateSlot = editMode ? canEditTemplates : canUpdatePlanningSlot
  const canDeleteSlot = editMode ? canEditTemplates : canDeletePlanningSlot
  const startDate = usePathwayTemplateEditStore((state) => state.startDate)
  const currentPathwayTemplateId = usePathwayTemplateEditStore(
    (state) => state.currentPathwayTemplate?.id,
  )
  const currentPathwayTemplate = pathwayTemplates?.find(
    (template) => template.id === currentPathwayTemplateId,
  )
  const clearPathwayTemplate = usePathwayTemplateEditStore(
    (state) => state.clearPathwayTemplate,
  )
  const findTemplate = (id: string) =>
    currentPathwayTemplate?.slotTemplates?.find((t) => t.id === id)
  const updateSlotUndoable = (
    slot: UndoSnapshot,
    changes: Omit<UpdateSlotParams, 'id'>,
  ) =>
    undoUpdateSlot(
      slot,
      changes,
      updateSlot.mutateAsync({ id: slot.id, ...changes }),
    )
  const updateTemplateUndoable = (
    template: UndoSnapshot,
    changes: Omit<UpdateSlotTemplateParams, 'id'>,
  ) =>
    undoUpdateTemplate(
      template,
      changes,
      updateSlotTemplate.mutateAsync({ id: template.id, ...changes }),
    )
  const deleteTemplateUndoable = (id: string) => {
    const template = findTemplate(id)
    const deleted = deleteSlotTemplate.mutateAsync(id)
    return template && currentPathwayTemplate
      ? [
          undoDeleteTemplate(
            id,
            buildTemplateDuplicateParams(
              template,
              template.offsetDays,
              currentPathwayTemplate.id,
            ),
            deleted,
          ),
        ]
      : []
  }

  const { undoLabel, handleUndo, undoConfirm, confirmUndo, cancelUndo } =
    usePlanningUndo()

  const undoButton = (
    <UndoButton label={undoLabel} onClick={() => void handleUndo()} />
  )

  const [view, setView] = useState<'calendar' | 'timeline'>('calendar')
  const { date } = Route.useSearch()
  // Un lien daté ouvre la semaine visée, même depuis la vue Timeline.
  useEffect(() => {
    if (date) {
      setView('calendar')
    }
  }, [date])
  const [isForbiddenWeekMode, setIsForbiddenWeekMode] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<PathwayDeleteTarget | null>(
    null,
  )
  const [hoveredPathway, setHoveredPathway] = useState<HoveredPathway | null>(
    null,
  )
  const [openEventId, setOpenEventId] = useState('')
  const [deleteConfirmEventId, setDeleteConfirmEventId] = useState<
    string | null
  >(null)
  const [openCreateSlotModal, setOpenCreateSlotModal] = useState(false)
  const [selectedDate, setSelectedDate] = useState<DateSelectInfo | null>(null)
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [eventTemplates, setEventTemplates] = useState<CalendarEvent[]>([])
  const [afficherInstancies, setAfficherInstancies] = useState(false)
  const [selectedSlotIds, setSelectedSlotIds] = useState<Set<string>>(new Set())
  const [hiddenPathwayIds, setHiddenPathwayIds] = useState<Set<string>>(
    new Set(),
  )

  const handleTogglePathwayFilter = useCallback(
    (id: string, checked: boolean) => {
      setHiddenPathwayIds((prev) => {
        const next = new Set(prev)
        if (checked) {
          next.delete(id)
        } else {
          next.add(id)
        }
        return next
      })
    },
    [],
  )

  const handleResetPathwayFilter = useCallback(() => {
    setHiddenPathwayIds(new Set())
  }, [])

  const handleHideAllPathways = useCallback(() => {
    setHiddenPathwayIds(
      new Set([
        NO_PATHWAY_KEY,
        ...(pathwayTemplates ?? []).map((template) => template.id),
      ]),
    )
  }, [pathwayTemplates])
  const { locations } = useLocationQueries()
  const [hiddenLocationIds, setHiddenLocationIds] = useState<Set<string>>(
    new Set(),
  )

  const handleToggleLocationFilter = useCallback(
    (id: string, checked: boolean) => {
      setHiddenLocationIds((prev) => {
        const next = new Set(prev)
        if (checked) {
          next.delete(id)
        } else {
          next.add(id)
        }
        return next
      })
    },
    [],
  )

  const handleResetLocationFilter = useCallback(() => {
    setHiddenLocationIds(new Set())
  }, [])

  const handleHideAllLocations = useCallback(() => {
    setHiddenLocationIds(
      new Set([
        NO_LOCATION_KEY,
        ...(locations ?? []).map((location) => location.id),
      ]),
    )
  }, [locations])
  const { soignants } = useSoignantQueries()
  const soignantsAffiches = useMemo(
    () => (soignants ?? []).filter((s) => !s.hidden),
    [soignants],
  )
  const soignantsVisibles = useMemo(
    () => new Set(soignantsAffiches.map((s) => s.id)),
    [soignantsAffiches],
  )
  const [hiddenSoignantIds, setHiddenSoignantIds] = useState<Set<string>>(
    new Set(),
  )

  const handleToggleSoignantFilter = useCallback(
    (id: string, checked: boolean) => {
      setHiddenSoignantIds((prev) => {
        const next = new Set(prev)
        if (checked) {
          next.delete(id)
        } else {
          next.add(id)
        }
        return next
      })
    },
    [],
  )

  const handleResetSoignantFilter = useCallback(() => {
    setHiddenSoignantIds(new Set())
  }, [])

  const handleHideAllSoignants = useCallback(() => {
    setHiddenSoignantIds(new Set([NO_SOIGNANT_KEY, ...soignantsVisibles]))
  }, [soignantsVisibles])
  // Semaine source figée à l'ouverture : la popup en déduit sa cible par défaut.
  const [weekAction, setWeekAction] = useState<{
    open: boolean
    mode: BulkWeekMode
    source: dayjs.Dayjs
  }>(() => ({ open: false, mode: 'duplicate', source: mondayOfViewedWeek() }))
  const closeWeekAction = () =>
    setWeekAction((action) => ({ ...action, open: false }))
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false)
  const [showThematicModal, setShowThematicModal] = useState(false)

  const handleToggleSelect = useCallback((eventId: string) => {
    setSelectedSlotIds((prev) => {
      const next = new Set(prev)
      if (next.has(eventId)) {
        next.delete(eventId)
      } else {
        next.add(eventId)
      }
      return next
    })
  }, [])

  // Dès qu'un créneau est coché, cliquer sur un créneau le coche au lieu de l'ouvrir.
  const isSelecting = selectedSlotIds.size > 0
  const handleClickSlot = useCallback(
    (eventId: string) => {
      if (!isSelecting) {
        setOpenEventId(eventId)
      } else if (/^(slot|template)_/.test(eventId)) {
        handleToggleSelect(eventId)
      }
    },
    [isSelecting, handleToggleSelect],
  )

  const handleSelectAll = useCallback((ids: string[]) => {
    setSelectedSlotIds((prev) => new Set([...prev, ...ids]))
  }, [])

  const handleClearSelection = useCallback(() => {
    setSelectedSlotIds(new Set())
  }, [])

  const afficherVerrouilles = useAfficherVerrouillesPlanning(
    (state) => state.afficher,
  )
  const visibleSlots = useMemo(() => {
    if (!slots) {
      return []
    }
    return slots.filter(
      (slot) =>
        !slot.archivedAt &&
        (afficherVerrouilles || !slot.locked) &&
        slotDesSoignants(slot, hiddenSoignantIds, soignantsVisibles) &&
        !hiddenPathwayIds.has(slot.pathway?.template?.id ?? NO_PATHWAY_KEY) &&
        !hiddenLocationIds.has(
          slot.location?.id ?? slot.locationID ?? NO_LOCATION_KEY,
        ),
    )
  }, [
    slots,
    afficherVerrouilles,
    hiddenSoignantIds,
    soignantsVisibles,
    hiddenPathwayIds,
    hiddenLocationIds,
  ])

  useEffect(() => {
    setEvents(
      buildCalendarEventsFromSlots(
        visibleSlots,
        editMode ? ['editable'] : ['default'],
        conflictLabels,
      ),
    )
  }, [visibleSlots, editMode, conflictLabels])

  useEffect(() => {
    if (currentPathwayTemplate?.slotTemplates) {
      setEventTemplates(
        buildCalendarEventsFromSlotTemplates(
          currentPathwayTemplate?.slotTemplates,
          startDate,
        ),
      )
    }
  }, [currentPathwayTemplate, startDate])

  const handleInstantiatePathway = (
    pathwayTemplateID: string,
    startDate: string,
  ) => {
    if (!canPlacePathway) {
      return
    }
    recordUndo('Placement du parcours', [
      undoInstantiatePathway(
        instantiatePathway.mutateAsync({ pathwayTemplateID, startDate }),
      ),
    ])
  }

  const handleSelectSlot = (dateSelectArg: DateSelectInfo) => {
    if (!canCreateSlot) {
      return
    }
    setSelectedDate(dateSelectArg)
    setOpenCreateSlotModal(true)
  }

  const handleCreateSlot = (
    newSlot: CreateSlotParams,
    recurrenceWeeks?: number,
  ) => {
    const weeks = recurrenceWeeks ?? 1
    const steps: Promise<UndoStep>[] = []
    const label = slotsLabel('Création', weeks)

    if (editMode) {
      const baseOffsetDays = dayjs
        .utc(newSlot.startDate)
        .diff(dayjs.utc(startDate), 'day')
      for (let w = 0; w < weeks; w++) {
        const offsetDays = baseOffsetDays + w * 7
        const slotTemplate = {
          startTime: newSlot.startDate,
          endTime: newSlot.endDate,
          offsetDays,
          thematicId: newSlot.thematicId,
          locationID: newSlot.locationID,
          description: newSlot.description ?? undefined,
          color: newSlot.color,
          isIndividual: newSlot.isIndividual,
          capacity: newSlot.capacity ?? undefined,
          soignantIDs: newSlot.soignantIDs ?? [],
          templateID: currentPathwayTemplate?.id,
        }
        steps.push(
          undoCreateTemplate(
            createSlotTemplate.mutateAsync(slotTemplate, {
              onSuccess: () => {
                if (w === weeks - 1) {
                  setOpenCreateSlotModal(false)
                }
              },
            }),
          ),
        )
      }
      recordUndo(label, steps)
    } else {
      for (let w = 0; w < weeks; w++) {
        const weekStart = dayjs.utc(newSlot.startDate).add(w * 7, 'day')
        const weekEnd = dayjs.utc(newSlot.endDate).add(w * 7, 'day')
        const weekSlot: CreateSlotParams = {
          ...newSlot,
          startDate: weekStart.toISOString(),
          endDate: weekEnd.toISOString(),
        }
        steps.push(undoCreateSlot(createSlot.mutateAsync(weekSlot)))
      }
      recordUndo(label, steps)
      setOpenCreateSlotModal(false)
    }
  }

  const handleEditSlot = (
    eventDropArg: EventDropInfo | EventResizeDoneInfo,
  ) => {
    const { id, startStr: start, endStr: end } = eventDropArg.event

    const slotId = id.replace(/^.*?_/, '')

    if (editMode) {
      const template = findTemplate(slotId)
      if (template) {
        recordUndo('Déplacement du créneau', [
          updateTemplateUndoable(template, {
            offsetDays: dayjs.utc(start).diff(dayjs.utc(startDate), 'day'),
            startTime: start,
            endTime: end,
          }),
        ])
      }
    } else {
      const slot = slots?.find((s) => s.id === slotId)
      if (slot) {
        recordUndo('Déplacement du créneau', [
          updateSlotUndoable(slot, { startDate: start, endDate: end }),
        ])
      }
    }
  }

  // Supprimer archive : le créneau et ses rendez-vous se restaurent depuis le journal.
  const archiveSelectedSlots = (ids: string[]) => {
    const archived = archiveSlots.mutateAsync(
      { ids, archived: true },
      {
        onSuccess: () =>
          toast({
            title: `${ids.length} créneau(x) supprimé(s)`,
            severity: TOAST_SEVERITY.SUCCESS,
            action: (
              <Button
                variant="none"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => archiveSlots.mutate({ ids, archived: false })}
              >
                Annuler
              </Button>
            ),
          }),
      },
    )
    recordUndo(slotsLabel('Suppression', ids.length), [
      undoArchiveSlots(ids, archived),
    ])
  }

  const handleDeleteEvent = (id: string) => {
    // Un créneau supprimé resté dans la sélection repartirait au back : 404.
    const eventId = `${editMode ? 'template' : 'slot'}_${id}`
    if (selectedSlotIds.has(eventId)) {
      handleToggleSelect(eventId)
    }
    if (editMode) {
      recordUndo('Suppression du créneau', deleteTemplateUndoable(id))
      return
    }
    archiveSelectedSlots([id])
  }

  const handleDeleteHoverSlot = (eventId: string) => {
    setDeleteConfirmEventId(eventId)
  }

  const handleConfirmDeleteHoverSlot = () => {
    if (!deleteConfirmEventId) {
      return
    }
    const id = deleteConfirmEventId.replace(/^.*?_/, '')
    handleDeleteEvent(id)
    setDeleteConfirmEventId(null)
  }

  const buildSlotDuplicateParams = (
    slot: NonNullable<typeof slots>[number],
    newStartDate: string,
    newEndDate: string,
  ): CreateSlotParams => ({
    startDate: newStartDate,
    endDate: newEndDate,
    copiedFromSlotID: slot.id,
    thematicId: slot.thematicId,
    locationID: slot.locationID,
    description: slot.description,
    color: slot.color,
    isIndividual: slot.isIndividual,
    capacity: slot.capacity ?? 1,
    soignantIDs: slot.soignants?.map((s) => s.id) ?? [],
  })

  const computeSlotNewDates = (
    slot: { startDate: string; endDate: string },
    targetWeekStart: dayjs.Dayjs,
  ) => {
    const slotStart = dayjs.utc(slot.startDate)
    const slotWeekStart = slotStart.isoWeekday(1).startOf('day')
    const dayOffset = slotStart.diff(slotWeekStart, 'day')
    const timeOfDay = slotStart.format('HH:mm:ss')
    const duration = dayjs.utc(slot.endDate).diff(slotStart, 'minute')

    const newStart = targetWeekStart.add(dayOffset, 'day')
    const newStartFull = dayjs.utc(
      `${newStart.format('YYYY-MM-DD')}T${timeOfDay}`,
    )
    const newEnd = newStartFull.add(duration, 'minute')
    return { newStart: newStartFull, newEnd }
  }

  const selectedIdsWithPrefix = (prefix: string) =>
    [...selectedSlotIds]
      .filter((eventId) => eventId.startsWith(prefix))
      .map((eventId) => eventId.replace(prefix, ''))

  const finishBulkOperation = (
    action: 'duplicate' | 'move',
    destination: string,
  ) => {
    const label = action === 'duplicate' ? 'dupliqué' : 'déplacé'
    toast({
      title:
        action === 'duplicate'
          ? 'Duplication en cours'
          : 'Déplacement en cours',
      message: `${selectedSlotIds.size} créneau(x) ${label}(s) sur ${destination}`,
      severity: TOAST_SEVERITY.SUCCESS,
    })
    handleClearSelection()
  }

  const handleDuplicateSlot = (eventId: string) => {
    if (eventId.startsWith('slot_')) {
      const slotId = eventId.replace('slot_', '')
      const slot = slots?.find((s) => s.id === slotId)
      if (!slot) {
        return
      }
      recordUndo('Duplication du créneau', [
        undoCreateSlot(
          createSlot.mutateAsync(
            buildSlotDuplicateParams(slot, slot.startDate, slot.endDate),
          ),
        ),
      ])
    } else if (eventId.startsWith('template_')) {
      const slotTemplate = findTemplate(eventId.replace('template_', ''))
      if (!slotTemplate || !currentPathwayTemplate) {
        return
      }
      recordUndo('Duplication du créneau', [
        undoCreateTemplate(
          createSlotTemplate.mutateAsync(
            buildTemplateDuplicateParams(
              slotTemplate,
              slotTemplate.offsetDays,
              currentPathwayTemplate.id,
            ),
          ),
        ),
      ])
    }
  }

  const handleToggleLock = (eventId: string, locked: boolean) => {
    if (!eventId.startsWith('slot_')) {
      return
    }
    const slot = slots?.find((s) => s.id === eventId.replace('slot_', ''))
    if (slot) {
      recordUndo(
        locked ? 'Verrouillage du créneau' : 'Déverrouillage du créneau',
        [updateSlotUndoable(slot, { locked })],
      )
    }
  }

  const handleBulkSlotOperation = (
    targetDate: dayjs.Dayjs,
    action: 'duplicate' | 'move',
  ) => {
    const targetWeekStart = targetDate.isoWeekday(1).utc().startOf('day')
    const steps: Promise<UndoStep>[] = []

    for (const slotId of selectedIdsWithPrefix('slot_')) {
      const slot = slots?.find((s) => s.id === slotId)
      if (!slot) {
        continue
      }

      const { newStart, newEnd } = computeSlotNewDates(slot, targetWeekStart)

      steps.push(
        action === 'duplicate'
          ? undoCreateSlot(
              createSlot.mutateAsync(
                buildSlotDuplicateParams(
                  slot,
                  newStart.toISOString(),
                  newEnd.toISOString(),
                ),
              ),
            )
          : updateSlotUndoable(slot, {
              startDate: newStart.toISOString(),
              endDate: newEnd.toISOString(),
            }),
      )
    }
    recordUndo(bulkLabel(action, steps.length), steps)

    finishBulkOperation(
      action,
      `la semaine du ${targetWeekStart.format('DD/MM/YYYY')}`,
    )
    closeWeekAction()
  }

  const handleBulkTemplateOperation = (
    targetWeekNum: number,
    action: 'duplicate' | 'move',
  ) => {
    if (!currentPathwayTemplate) {
      return
    }

    const steps: Promise<UndoStep>[] = []
    for (const templateId of selectedIdsWithPrefix('template_')) {
      const slotTemplate = findTemplate(templateId)
      if (!slotTemplate) {
        continue
      }

      const dayInWeek = (slotTemplate.offsetDays ?? 0) % 7
      const newOffsetDays = (targetWeekNum - 1) * 7 + dayInWeek

      steps.push(
        action === 'duplicate'
          ? undoCreateTemplate(
              createSlotTemplate.mutateAsync(
                buildTemplateDuplicateParams(
                  slotTemplate,
                  newOffsetDays,
                  currentPathwayTemplate.id,
                ),
              ),
            )
          : updateTemplateUndoable(slotTemplate, {
              offsetDays: newOffsetDays,
              startTime: slotTemplate.startTime,
              endTime: slotTemplate.endTime,
            }),
      )
    }
    recordUndo(bulkLabel(action, steps.length), steps)

    finishBulkOperation(action, `la semaine ${targetWeekNum}`)
    closeWeekAction()
  }

  const handleBulkDelete = () => {
    const ids = selectedIdsWithPrefix(editMode ? 'template_' : 'slot_')

    if (editMode) {
      recordUndo(
        slotsLabel('Suppression', ids.length),
        ids.flatMap(deleteTemplateUndoable),
      )
    } else {
      archiveSelectedSlots(ids)
    }
    setShowBulkDeleteModal(false)
    handleClearSelection()
  }

  const selectedTemplates = () =>
    selectionTemplates(
      [...selectedSlotIds],
      slots ?? [],
      currentPathwayTemplate?.slotTemplates ?? [],
    )

  const handleBulkThematic = (changes: ThematicChanges) => {
    recordUndo(
      'Modification de la thématique',
      selectedTemplates().map(({ slotId, template }) =>
        slotId
          ? updateSlotUndoable(template, changes)
          : updateTemplateUndoable(template, changes),
      ),
    )
    toast({
      title: 'Créneaux modifiés',
      message: `${selectedSlotIds.size} créneau(x) modifié(s)`,
      severity: TOAST_SEVERITY.SUCCESS,
    })
    handleClearSelection()
  }

  const bulkActions: Record<BulkAction, () => void> = {
    duplicate: () =>
      setWeekAction({
        open: true,
        mode: 'duplicate',
        source: mondayOfViewedWeek(),
      }),
    move: () =>
      setWeekAction({ open: true, mode: 'move', source: mondayOfViewedWeek() }),
    thematic: () => setShowThematicModal(true),
    delete: () => setShowBulkDeleteModal(true),
  }
  const handleBulkActionChange = (action: BulkAction) => bulkActions[action]()

  const handleForbiddenWeekCreate = (date: string) => {
    setCreateForbiddenWeekDate(date)
  }

  const handleForbiddenWeekDelete = (id: string) => {
    const week = forbiddenWeeks?.find((fw) => fw.id === id)
    if (week) {
      setDeleteForbiddenWeekTarget({
        id: week.id,
        startOfWeek: week.startOfWeek,
      })
    }
  }

  const mergedEvents = useMemo(() => {
    if (!editMode) {
      return events
    }
    if (!afficherInstancies) {
      return eventTemplates
    }
    // Cadre transparent : seul le contenu, en teinte claire, reste visible.
    return [
      ...eventTemplates.map((event) => ({
        ...event,
        className:
          'border-2 border-[color-mix(in_oklab,var(--fc-event-color)_55%,black)]',
      })),
      ...events.map((event) => ({
        ...event,
        backgroundColor: 'transparent',
        borderColor: 'transparent',
      })),
    ]
  }, [events, eventTemplates, editMode, afficherInstancies])

  useEffect(() => {
    if (editMode) {
      setView('calendar')
    }
    handleClearSelection()
    // `handleClearSelection` est memoise avec une liste vide : sa reference ne change jamais,
    // l'ajouter ne fait donc pas re-jouer cet effet.
  }, [editMode, handleClearSelection])

  const pathwayEvents = useMemo<CalendarEvent[]>(() => {
    if (!pathways) {
      return []
    }
    if (hiddenPathwayIds.size === 0) {
      return buildPathwayEvents(pathways)
    }
    return buildPathwayEvents(
      pathways.filter(
        (pathway) =>
          !hiddenPathwayIds.has(
            pathway.template?.id ?? pathway.pathwayTemplateID ?? NO_PATHWAY_KEY,
          ),
      ),
    )
  }, [pathways, hiddenPathwayIds])

  const forbiddenWeekBackgroundEvents = useMemo(() => {
    return (forbiddenWeeks ?? []).map((fw) => ({
      id: `forbidden_${fw.id}`,
      start: dayjs.utc(fw.startOfWeek).format('YYYY-MM-DD'),
      end: dayjs.utc(fw.startOfWeek).add(7, 'day').format('YYYY-MM-DD'),
      display: 'background' as const,
      color: 'rgba(239, 68, 68, 0.20)',
    }))
  }, [forbiddenWeeks])

  // FullCalendar compare ses options par identité : une fonction recréée à
  // chaque rendu ferait rater le cache de dateEnv et reconstruirait toute la
  // grille annuelle à chaque rendu. On mémoïse donc la fonction elle-même,
  // pas seulement son résultat.
  const weekNumberCalculation = useMemo<'ISO' | ((date: Date) => number)>(
    () =>
      planningCycle
        ? (date: Date) => cycleWeekNumber(dayjs.utc(date), planningCycle) ?? 0
        : 'ISO',
    [planningCycle],
  )

  const handleTimelineDateClick = (info: { dateStr: string }) => {
    if (!isForbiddenWeekMode) {
      return
    }
    const clickedDate = dayjs.utc(info.dateStr)
    const matchingForbiddenWeek = (forbiddenWeeks ?? []).find((fw) => {
      const start = dayjs.utc(fw.startOfWeek)
      return (
        (clickedDate.isSame(start) || clickedDate.isAfter(start)) &&
        clickedDate.isBefore(start.add(7, 'day'))
      )
    })
    if (matchingForbiddenWeek) {
      handleForbiddenWeekDelete(matchingForbiddenWeek.id)
    } else {
      handleForbiddenWeekCreate(info.dateStr)
    }
  }

  const forbiddenWeekList = forbiddenWeeks ?? []
  const templateList = pathwayTemplates ?? []
  const pathwayFilter = (
    <PathwayFilter
      templates={templateList}
      hiddenIds={hiddenPathwayIds}
      onToggle={handleTogglePathwayFilter}
      onReset={handleResetPathwayFilter}
      onHideAll={handleHideAllPathways}
    />
  )
  const selectAllButton = (
    <SelectAllButton
      events={mergedEvents}
      hidden={false}
      selectedIds={selectedSlotIds}
      onSelectAll={handleSelectAll}
      onClear={handleClearSelection}
    />
  )
  // En édition de modèle, la grille n'affiche ni semaines interdites ni cycle.
  const calendarModeProps = editMode
    ? {
        forbiddenWeeks: [],
        weekAnchorDate: startDate,
        datesReelles: afficherInstancies,
        planningCycle: undefined,
        barre: 'minimale' as const,
        filtresBarre: selectAllButton,
      }
    : {
        forbiddenWeeks: forbiddenWeekList,
        weekAnchorDate: undefined,
        initialDate: date,
        planningCycle,
        barre: 'complete' as const,
        filtresBarre: (
          <>
            <FiltresRegroupes
              actifs={
                [hiddenPathwayIds, hiddenLocationIds, hiddenSoignantIds].filter(
                  (masques) => masques.size > 0,
                ).length
              }
            >
              <PathwayFilter
                sousMenu
                templates={templateList}
                hiddenIds={hiddenPathwayIds}
                onToggle={handleTogglePathwayFilter}
                onReset={handleResetPathwayFilter}
                onHideAll={handleHideAllPathways}
              />
              <LocationFilter
                sousMenu
                locations={locations ?? []}
                hiddenIds={hiddenLocationIds}
                onToggle={handleToggleLocationFilter}
                onReset={handleResetLocationFilter}
                onHideAll={handleHideAllLocations}
              />
              <SoignantFilter
                sousMenu
                soignants={soignantsAffiches}
                hiddenIds={hiddenSoignantIds}
                onToggle={handleToggleSoignantFilter}
                onReset={handleResetSoignantFilter}
                onHideAll={handleHideAllSoignants}
              />
            </FiltresRegroupes>
            {selectAllButton}
          </>
        ),
      }

  const isSlot = openEventId.startsWith('slot_')
  const isTemplate = openEventId.startsWith('template_')
  const slotId = openEventId.replace(/^.*?_/, '')

  return (
    <DashboardLayout
      components={canEditTemplates ? ['pathway', 'planning'] : ['planning']}
      quickActions={
        canBlockWeeks
          ? [
              <ForbiddenWeekModeButton
                key="forbidden-week-mode"
                active={isForbiddenWeekMode}
                onClick={() => {
                  if (view !== 'timeline') {
                    setView('timeline')
                  }
                  setIsForbiddenWeekMode((prev) => !prev)
                }}
              />,
            ]
          : []
      }
    >
      <div className="relative flex-1 bg-background rounded-lg flex flex-col w-full">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-3.5">
          <PageTitre>Planning</PageTitre>

          {!editMode && (
            <>
              <ToggleGroup
                className={SEGMENTS}
                value={view}
                onValueChange={(v: string) => {
                  if (v) {
                    setView(v as 'calendar' | 'timeline')
                    if (v !== 'timeline') {
                      setIsForbiddenWeekMode(false)
                    }
                  }
                }}
              >
                <ToggleGroupItem value="calendar" className={SEGMENT}>
                  <CalendarDays className="h-4 w-4" />
                  Calendrier
                </ToggleGroupItem>
                <ToggleGroupItem value="timeline" className={SEGMENT}>
                  <GanttChart className="h-4 w-4" />
                  Timeline
                </ToggleGroupItem>
              </ToggleGroup>

              <span className="flex-1" />

              {undoButton}

              <HistoriqueButton />

              <ExportButton onClick={() => setExportOpen(true)} />

              <PlusActions
                onCycle={() => setCycleOpen(true)}
                onRegenerate={() => setRegenerateOpen(true)}
              />
            </>
          )}
          {editMode && (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-destructive text-white">
                <RouteIcon size={16} />
              </span>
              <div className="min-w-48 flex-1">
                <p className="text-sm font-semibold text-foreground">
                  Édition du parcours théorique{' '}
                  <span
                    className="ml-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
                    style={{ backgroundColor: currentPathwayTemplate?.color }}
                  />{' '}
                  {currentPathwayTemplate?.name}
                </p>
                <p className="truncate text-xs text-text-light">
                  Les modifications portent sur le modèle, pas sur le planning
                  réel.
                </p>
              </div>
              {undoButton}
              <Button
                variant="outline"
                size="sm"
                className="h-[38px] whitespace-nowrap"
                aria-pressed={afficherInstancies}
                title={`${afficherInstancies ? 'Masquer' : 'Afficher'} les créneaux déjà placés au planning`}
                onClick={() => setAfficherInstancies((v) => !v)}
              >
                {afficherInstancies ? <EyeOff size={14} /> : <Eye size={14} />}
                Créneaux placés
              </Button>
              <ToggleGroup
                aria-label="État du parcours"
                className={SEGMENTS}
                value={
                  estBrouillon(currentPathwayTemplate) ? 'brouillon' : 'publie'
                }
                onValueChange={(v: string) => {
                  if (v) {
                    setEtatParcoursOpen(true)
                  }
                }}
              >
                <ToggleGroupItem
                  value="brouillon"
                  className={`${SEGMENT} data-[state=on]:text-amber-700`}
                >
                  <FilePen size={14} />
                  Brouillon
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="publie"
                  className={`${SEGMENT} data-[state=on]:text-green-700`}
                >
                  <Send size={14} />
                  Publié
                </ToggleGroupItem>
              </ToggleGroup>
              <Button
                size="sm"
                className="h-[38px] whitespace-nowrap"
                onClick={clearPathwayTemplate}
              >
                <X size={14} />
                Terminer l'édition
              </Button>
            </div>
          )}
        </div>

        {(canCreateSlot || canUpdateSlot || canDeleteSlot) &&
          selectedSlotIds.size > 0 && (
            <SelectionBar
              count={selectedSlotIds.size}
              onDelete={canDeleteSlot ? bulkActions.delete : () => undefined}
              onClear={handleClearSelection}
            >
              {canCreateSlot && (
                <button
                  type="button"
                  className={BAR_BUTTON}
                  onClick={() => handleBulkActionChange('duplicate')}
                >
                  <Copy size={16} />
                  Dupliquer…
                </button>
              )}
              {canUpdateSlot && (
                <button
                  type="button"
                  className={BAR_BUTTON}
                  onClick={() => handleBulkActionChange('move')}
                >
                  <CalendarArrowUp size={16} />
                  Déplacer…
                </button>
              )}
              {/* Toute nouvelle action va dans « Plus », les destructrices en dernier sous un séparateur. */}
              {(canUpdateSlot || canDeleteSlot) && (
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type="button"
                      className={`${BAR_BUTTON} data-[state=open]:bg-white/15`}
                    >
                      Plus
                      <ChevronUp size={14} />
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      side="top"
                      align="start"
                      sideOffset={8}
                      collisionPadding={8}
                      className="z-50 w-[260px] rounded-[10px] border border-border bg-primary-foreground p-1 shadow-[0_16px_40px_rgba(4,24,43,.22)]"
                    >
                      {canUpdateSlot && (
                        <DropdownMenu.Item
                          className={MENU_ITEM}
                          onSelect={() => handleBulkActionChange('thematic')}
                        >
                          <Tags size={16} />
                          Modifier la thématique
                        </DropdownMenu.Item>
                      )}
                      {canUpdateSlot && canDeleteSlot && (
                        <DropdownMenu.Separator className="mx-1 my-1 h-px bg-border" />
                      )}
                      {canDeleteSlot && (
                        <DropdownMenu.Item
                          className={`${MENU_ITEM} text-red-700`}
                          onSelect={() => handleBulkActionChange('delete')}
                        >
                          <Trash2 size={16} />
                          Supprimer la sélection
                          <span className="ml-auto text-xs text-[#94a3b8]">
                            Suppr
                          </span>
                        </DropdownMenu.Item>
                      )}
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              )}
            </SelectionBar>
          )}

        <div className="flex flex-col h-full">
          <div className="flex-1 min-h-0 overflow-hidden">
            {view === 'calendar' ? (
              <Calendar
                key={date}
                events={mergedEvents}
                overlap={false}
                handleSelectEvent={handleSelectSlot}
                handleEditEvent={handleEditSlot}
                handleDropEvent={handleInstantiatePathway}
                handleClickEvent={handleClickSlot}
                handleOpenEvent={setOpenEventId}
                editMode={editMode}
                editable={canUpdateSlot}
                onDuplicate={canCreateSlot ? handleDuplicateSlot : undefined}
                onDelete={canDeleteSlot ? handleDeleteHoverSlot : undefined}
                onToggleLock={canUpdateSlot ? handleToggleLock : undefined}
                selectedSlotIds={selectedSlotIds}
                onToggleSelect={handleToggleSelect}
                onRangeChange={handleRangeChange}
                showSecondaryTags={false}
                {...calendarModeProps}
              />
            ) : (
              <div className="flex h-full flex-col">
                <PlanningTimeline
                  controller={controleurAnnee}
                  filtres={pathwayFilter}
                  isForbiddenWeekMode={isForbiddenWeekMode}
                  weekNumberCalculation={weekNumberCalculation}
                  events={[...pathwayEvents, ...forbiddenWeekBackgroundEvents]}
                  onDateClick={handleTimelineDateClick}
                  onInstantiatePathway={handleInstantiatePathway}
                  onHoverPathway={setHoveredPathway}
                  onPathwayClick={
                    canPlacePathway ? setDeleteTarget : () => undefined
                  }
                />
              </div>
            )}
          </div>
        </div>

        <PathwayTooltip pathway={hoveredPathway} />

        <EtatParcoursForm
          template={currentPathwayTemplate}
          open={etatParcoursOpen}
          setOpen={setEtatParcoursOpen}
        />

        <PathwayDeletePopover
          target={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={(id) => {
            deletePathway.mutate(id)
            handleClearSelection()
          }}
        />

        <ConfirmDeleteForm
          open={!!deleteConfirmEventId}
          setOpen={(open) => {
            if (!open) {
              setDeleteConfirmEventId(null)
            }
          }}
          onConfirm={handleConfirmDeleteHoverSlot}
          loading={archiveSlots.isPending || deleteSlotTemplate.isPending}
          title="Supprimer le créneau"
          description="Voulez-vous vraiment supprimer ce créneau ? Un administrateur pourra le restaurer."
        />

        <BulkThematicForm
          open={showThematicModal}
          setOpen={(open) => {
            setShowThematicModal(open)
          }}
          soignantIdsPerSlot={selectedTemplates().map(({ template }) =>
            template.soignants.map((soignant) => soignant.id),
          )}
          onConfirm={handleBulkThematic}
        />

        <ConfirmDeleteForm
          open={showBulkDeleteModal}
          setOpen={(open) => {
            setShowBulkDeleteModal(open)
          }}
          onConfirm={handleBulkDelete}
          title="Supprimer la sélection"
          description={`Voulez-vous vraiment supprimer ${selectedSlotIds.size} créneau(x) ? Ceux qui portent des rendez-vous seront conservés plutôt que supprimés.`}
        />

        <ConfirmDeleteForm
          open={!!undoConfirm}
          setOpen={(open) => {
            if (!open) {
              cancelUndo()
            }
          }}
          onConfirm={confirmUndo}
          title={`Annuler : ${undoConfirm?.label ?? ''}`}
          description={`${undoConfirm?.appointments} rendez-vous ont été posés depuis la création. Les créneaux seront supprimés avec eux, un administrateur pourra les restaurer depuis l'Historique.`}
          confirmLabel="Confirmer"
          confirmLoadingLabel="Annulation..."
          confirmIcon={<Undo2 className="w-4 h-4" />}
        />

        <AddSlotForm
          open={openCreateSlotModal}
          setOpen={setOpenCreateSlotModal}
          startDate={selectedDate?.startStr}
          endDate={selectedDate?.endStr}
          color={currentPathwayTemplate?.color}
          handleCreateSlot={handleCreateSlot}
        />

        <EventSheet
          open={isSlot && !editMode}
          setOpen={setOpenEventId}
          eventID={slotId}
          handleDeleteEvent={handleDeleteEvent}
        />

        <EventTemplateSheet
          open={isTemplate && editMode}
          setOpen={setOpenEventId}
          eventTemplateID={slotId}
          handleDeleteEvent={handleDeleteEvent}
        />

        <CreateForbiddenWeekForm
          open={!!createForbiddenWeekDate}
          setOpen={(open) => {
            if (!open) {
              setCreateForbiddenWeekDate(null)
            }
          }}
          date={createForbiddenWeekDate}
          onConfirm={(date) => {
            createForbiddenWeek.mutate(date, {
              onSuccess: () => setCreateForbiddenWeekDate(null),
            })
          }}
          loading={createForbiddenWeek.isPending}
        />

        <DeleteForbiddenWeekForm
          open={!!deleteForbiddenWeekTarget}
          setOpen={(open) => {
            if (!open) {
              setDeleteForbiddenWeekTarget(null)
            }
          }}
          startOfWeek={deleteForbiddenWeekTarget?.startOfWeek ?? null}
          onConfirm={() => {
            if (deleteForbiddenWeekTarget) {
              deleteForbiddenWeek.mutate(deleteForbiddenWeekTarget.id, {
                onSuccess: () => setDeleteForbiddenWeekTarget(null),
              })
            }
          }}
          loading={deleteForbiddenWeek.isPending}
        />

        {editMode ? (
          <BulkWeekForm
            open={weekAction.open}
            setOpen={(open) => !open && closeWeekAction()}
            mode={weekAction.mode}
            count={selectedSlotIds.size}
            editMode
            sourceWeek={templateWeekOf(weekAction.source, startDate)}
            weekCount={templateWeekCount(currentPathwayTemplate?.slotTemplates)}
            onConfirm={(week) =>
              handleBulkTemplateOperation(week, weekAction.mode)
            }
          />
        ) : (
          <BulkWeekForm
            open={weekAction.open}
            setOpen={(open) => !open && closeWeekAction()}
            mode={weekAction.mode}
            count={selectedSlotIds.size}
            sourceWeek={weekAction.source}
            planningCycle={planningCycle}
            forbiddenWeeks={forbiddenWeekList}
            onConfirm={(weekDate) =>
              handleBulkSlotOperation(weekDate, weekAction.mode)
            }
          />
        )}

        <RegeneratePathwaysForm
          open={regenerateOpen}
          setOpen={setRegenerateOpen}
          templates={templateList}
        />

        <PlanningCycleForm
          open={cycleOpen}
          setOpen={setCycleOpen}
          cycle={planningCycle}
          onSave={(cycle) =>
            savePlanningCycle.mutate(cycle, {
              onSuccess: () => setCycleOpen(false),
            })
          }
          onReset={() =>
            resetPlanningCycle.mutate(undefined, {
              onSuccess: () => setCycleOpen(false),
            })
          }
          isPending={
            savePlanningCycle.isPending || resetPlanningCycle.isPending
          }
        />

        {exportOpen && (
          <PlanningExportModal
            initialDate={usePlanningStore.getState().viewStart}
            initialExcludedPathwayIds={hiddenPathwayIds}
            initialExcludedLocationIds={hiddenLocationIds}
            onClose={() => setExportOpen(false)}
          />
        )}
      </div>
    </DashboardLayout>
  )
}

type HoveredPathway = {
  title: string
  start: string
  end: string
  x: number
  y: number
}

type PathwayDeleteTarget = {
  id: string
  title: string
  anchor: { getBoundingClientRect: () => DOMRect }
}

const MORE_ITEM =
  'flex cursor-pointer gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground outline-none select-none data-highlighted:bg-[#f8fafc]'

// Toutes les actions du planning ; les suppressions s'y restaurent.
const ACTIONS_PLANNING = [
  'planning.created',
  'planning.updated',
  'planning.deleted',
  'planning.restored',
].join(',')

function ExportButton({ onClick }: { onClick: () => void }) {
  if (!useCan('pdf:export')) {
    return null
  }
  return (
    <Button
      variant="outline"
      className="h-[38px] rounded-lg px-3.5"
      onClick={onClick}
    >
      <Printer size={16} />
      Exporter
    </Button>
  )
}

function UndoButton({
  label,
  onClick,
}: {
  label?: string
  onClick: () => void
}) {
  return (
    <Button
      variant="outline"
      className="h-[38px] rounded-lg px-3.5"
      disabled={!label}
      title={label ? `Annuler : ${label} (Ctrl+Z)` : 'Rien à annuler'}
      onClick={onClick}
    >
      <Undo2 size={16} />
      Annuler
    </Button>
  )
}

function HistoriqueButton() {
  const params = Route.useParams()
  if (!useCan('service-journal:read')) {
    return null
  }
  return (
    <Button variant="outline" className="h-[38px] rounded-lg px-3.5" asChild>
      <Link
        to="/e/$establishmentId/s/$serviceId/activity-log"
        params={params}
        search={{ action: ACTIONS_PLANNING }}
      >
        <History size={16} />
        Historique
      </Link>
    </Button>
  )
}

// Chaque action a sa clé : le cycle `planning-cycle:write`, la mise à jour `pathway-templates:write`.
function PlusActions({
  onCycle,
  onRegenerate,
}: {
  onCycle: () => void
  onRegenerate: () => void
}) {
  const canCycle = useCan('planning-cycle:write')
  const canRegenerate = useCan('pathway-templates:write')
  if (!(canCycle || canRegenerate)) {
    return null
  }
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="outline"
          size="icon"
          aria-label="Plus d'actions"
          title="Plus d'actions"
          className="size-[38px] rounded-lg focus-visible:bg-muted focus-visible:ring-0 data-[state=open]:bg-muted"
        >
          <Ellipsis size={18} />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        {/* Les actions secondaires vont ici ; Exporter reste à part. */}
        <DropdownMenu.Content
          className="z-50 w-[310px] rounded-[10px] border border-border bg-primary-foreground p-1 shadow-[0_16px_40px_rgba(4,24,43,.18)]"
          align="end"
          sideOffset={6}
          collisionPadding={8}
        >
          {canCycle && (
            <DropdownMenu.Item onSelect={() => onCycle()} className={MORE_ITEM}>
              <Repeat size={16} className="mt-0.5 shrink-0" />
              <span className="flex flex-col gap-0.5">
                Configurer le cycle de semaines
                <span className="text-xs leading-snug text-text-light">
                  S1, S2… au lieu des numéros de l'année
                </span>
              </span>
            </DropdownMenu.Item>
          )}
          {canRegenerate && (
            <DropdownMenu.Item
              onSelect={() => onRegenerate()}
              className={MORE_ITEM}
            >
              <RefreshCw size={16} className="mt-0.5 shrink-0" />
              <span className="flex flex-col gap-0.5">
                Mettre à jour les parcours instanciés
                <span className="text-xs leading-snug text-text-light">
                  Applique les changements des modèles aux parcours déjà créés
                </span>
              </span>
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

function ForbiddenWeekModeButton({
  active,
  onClick,
}: {
  active: boolean
  onClick: () => void
}) {
  return (
    <Button
      variant={active ? 'destructive' : 'gradient'}
      className="w-full transition duration-200"
      onClick={onClick}
    >
      {active ? 'Quitter le mode' : 'Planifier semaines interdites'}
    </Button>
  )
}

function PlanningTimeline({
  controller,
  filtres,
  isForbiddenWeekMode,
  weekNumberCalculation,
  events,
  onDateClick,
  onInstantiatePathway,
  onHoverPathway,
  onPathwayClick,
}: {
  controller: CalendarController
  filtres: ReactNode
  isForbiddenWeekMode: boolean
  weekNumberCalculation: 'ISO' | ((date: Date) => number)
  events: EventInput[]
  onDateClick: (info: { dateStr: string }) => void
  onInstantiatePathway: (pathwayTemplateID: string, startDate: string) => void
  onHoverPathway: (pathway: HoveredPathway | null) => void
  onPathwayClick: (target: PathwayDeleteTarget) => void
}) {
  const lastDropTimeRef = useRef<number>(0)
  // Planifier une semaine interdite : la semaine survolée s'annonce en rouge.
  const forbiddenWeekRowClass = isForbiddenWeekMode
    ? 'cursor-pointer hover:bg-red-500/20'
    : undefined
  return (
    <div className="flex h-full flex-col">
      <BarreCalendrier
        controller={controller}
        vues={[
          { type: 'multiMonthYear', libelle: 'Grille' },
          { type: 'dayGridYear', libelle: 'Liste' },
        ]}
        filtres={filtres}
      />
      {isForbiddenWeekMode && (
        <p className="mb-3 rounded-md bg-red-100 px-3 py-2 text-sm text-red-700">
          Ajout de semaines interdites : cliquez sur une semaine pour
          l'interdire ou la rétablir.
        </p>
      )}
      <FullCalendar
        controller={controller}
        plugins={[
          breezyTheme,
          dayGridPlugin,
          multiMonthPlugin,
          interactionPlugin,
        ]}
        initialView="multiMonthYear"
        locale={frLocale}
        timeZone="UTC"
        weekends={true}
        headerToolbar={false}
        // Pas de cadre autour de la grille, la carte de l'écran l'entoure déjà.
        viewClass="rounded-none border-0"
        // Le thème ne fait que teinter les événements : parcours et semaines interdites
        // gardent leur couleur, pleine.
        backgroundEventClass="bg-[var(--fc-event-color)] opacity-100"
        rowEventClass="bg-[var(--fc-event-color)]"
        rowEventTitleClass="text-[var(--fc-event-contrast-color)] opacity-100"
        dayRowClass={forbiddenWeekRowClass}
        // Marge à gauche, hors des bordures : les numéros de semaine s'y placent.
        // Sur plusieurs colonnes, le mois est encadré : la marge passe dans le cadre.
        singleMonthClass={(info) =>
          info.multiMonthColumns > 1 ? '[&_[role=row]]:ms-6' : 'ms-6'
        }
        views={{
          dayGridYear: {
            tableHeaderClass: 'ms-6',
            dayRowClass: cn('ms-6', forbiddenWeekRowClass),
            // En Liste, le lundi et le 1er du mois rappellent le mois et l'année.
            dayCellTopContent: (arg) => {
              const day = dayjs.utc(arg.date)
              return day.date() === 1 || day.isoWeekday() === 1 ? (
                <span className="font-semibold text-foreground">
                  {day.format('D MMMM YYYY')}
                </span>
              ) : (
                arg.dayNumberText
              )
            },
          },
        }}
        singleMonthMinWidth={600}
        inlineWeekNumberClass="right-full w-6 border-0 px-0 text-center bg-transparent text-sm font-semibold text-foreground empty:hidden"
        weekNumbers={true}
        weekNumberFormat={{ week: 'numeric' }}
        // 0 = semaine interdite, hors cycle : pas de numéro.
        inlineWeekNumberContent={(arg) => (arg.num ? arg.text : '')}
        // FullCalendar transmet ici dateEnv.toDate(marker), pas le
        // marker interne : le Date obtenu porte ses champs dans le
        // fuseau de dateEnv. Le dayjs.utc(date) ci-dessous ne donne
        // le bon résultat que parce que cette instance a
        // timeZone="UTC" — avec 'local' (le défaut FullCalendar),
        // toute la grille annuelle se décalerait d'une semaine en
        // Europe/Paris.
        weekNumberCalculation={weekNumberCalculation}
        dayMaxEvents={false}
        dayMaxEventRows={false}
        height="100%"
        events={events}
        editable={false}
        selectable={false}
        droppable={true}
        dateClick={onDateClick}
        drop={(info) => {
          const now = Date.now()
          if (now - lastDropTimeRef.current < 500) {
            return
          }
          lastDropTimeRef.current = now
          const pathwayId = info.draggedEl.getAttribute('data-pathway-id')
          const weekStart = dayjs.utc(info.date).isoWeekday(1).startOf('day')
          if (pathwayId) {
            onInstantiatePathway(pathwayId, weekStart.toISOString())
          }
        }}
        eventDidMount={(info) => {
          if (info.event.extendedProps.type === 'pathway') {
            info.el.setAttribute('data-pathway-id', info.event.id)
            info.el.style.cursor = 'pointer'
          }
        }}
        eventMouseEnter={(info) => {
          if (
            info.event.extendedProps.type === 'pathway' &&
            info.event.start &&
            info.event.end
          ) {
            const rect = info.el.getBoundingClientRect()
            onHoverPathway({
              title: info.event.title,
              start: dayjs.utc(info.event.start).format('DD/MM/YYYY'),
              end: dayjs
                .utc(info.event.end)
                .subtract(1, 'day')
                .format('DD/MM/YYYY'),
              x: rect.left + rect.width / 2,
              y: rect.top,
            })
            const segments = document.querySelectorAll<HTMLElement>(
              `[data-pathway-id="${info.event.id}"]`,
            )
            segments.forEach((el) => {
              el.style.filter =
                'brightness(1.15) drop-shadow(0 2px 8px rgba(0,0,0,0.25))'
              el.style.zIndex = '10'
              el.style.transition = 'filter 0.15s ease'
            })
          }
        }}
        eventMouseLeave={(info) => {
          onHoverPathway(null)
          const segments = document.querySelectorAll<HTMLElement>(
            `[data-pathway-id="${info.event.id}"]`,
          )
          segments.forEach((el) => {
            el.style.filter = ''
            el.style.zIndex = ''
          })
        }}
        eventClick={(info) => {
          if (isForbiddenWeekMode) {
            return
          }
          if (info.event.id.startsWith('forbidden_')) {
            return
          }
          const x = info.jsEvent.clientX
          const rect = info.el.getBoundingClientRect()
          const y = rect.top + rect.height / 2
          onPathwayClick({
            id: info.event.id,
            title: info.event.title,
            anchor: {
              getBoundingClientRect: () => new DOMRect(x, y, 0, 0),
            },
          })
        }}
      />
    </div>
  )
}

function PathwayTooltip({ pathway }: { pathway: HoveredPathway | null }) {
  if (!pathway) {
    return null
  }
  return (
    <div
      className="pointer-events-none fixed z-[200] max-w-xs rounded-md border border-border bg-popover px-3 py-2 text-xs text-text-dark shadow-md"
      style={{
        left: pathway.x,
        top: pathway.y,
        transform: 'translate(-50%, -100%) translateY(-8px)',
      }}
    >
      <p className="mb-1 font-semibold">{pathway.title}</p>
      <p>
        {pathway.start} – {pathway.end}
      </p>
    </div>
  )
}

function PathwayDeletePopover({
  target,
  onClose,
  onConfirm,
}: {
  target: PathwayDeleteTarget | null
  onClose: () => void
  onConfirm: (id: string) => void
}) {
  return (
    <PopoverRoot
      open={!!target}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      {target && <PopoverAnchor virtualRef={{ current: target.anchor }} />}
      <PopoverContent
        side="top"
        align="center"
        sideOffset={10}
        className="w-56 p-0 shadow-lg"
      >
        <PopoverArrow
          width={14}
          height={7}
          style={{
            fill: 'var(--popover)',
            stroke: 'var(--border)',
            strokeWidth: 1,
          }}
        />

        <div className="px-4 pt-4 pb-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Surtitre variante="menu">Supprimer le parcours</Surtitre>
              <p className="mt-1 text-sm font-medium text-text-dark leading-snug line-clamp-2">
                {target?.title}
              </p>
            </div>
            <PopoverClose className="mt-0.5 shrink-0 rounded p-0.5 text-text-light hover:text-text hover:bg-muted transition-colors cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </PopoverClose>
          </div>
        </div>

        <div className="mx-4 border-t border-border" />

        <div className="flex gap-2 p-3">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 h-8 text-xs"
            onClick={onClose}
          >
            Annuler
          </Button>
          <Button
            variant="destructive"
            size="sm"
            className="flex-1 h-8 text-xs gap-1.5"
            onClick={() => {
              if (target) {
                onConfirm(target.id)
                onClose()
              }
            }}
          >
            <Trash2 className="h-3 w-3" />
            Supprimer
          </Button>
        </div>
      </PopoverContent>
    </PopoverRoot>
  )
}
