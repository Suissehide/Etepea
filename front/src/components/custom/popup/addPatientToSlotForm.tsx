import { useStore } from '@tanstack/react-form'
import { useNavigate } from '@tanstack/react-router'
import dayjs, { type Dayjs } from 'dayjs'
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  ChevronRight,
  ChevronsDown,
  Users,
  X,
} from 'lucide-react'
import type React from 'react'
import { createContext, useContext, useMemo, useState } from 'react'

import { APPOINTMENT_TYPE_OPTIONS } from '../../../constants/appointment.constant.ts'
import { TOAST_SEVERITY } from '../../../constants/ui.constant.ts'
import { useAppForm } from '../../../hooks/formConfig.tsx'
import { useCan } from '../../../hooks/useCan.ts'
import { useToast } from '../../../hooks/useToast.ts'
import { hexToRGBA } from '../../../libs/color.ts'
import {
  type FreeInterval,
  freeIntervalEnd,
  getTrancheChoice,
  getUpcomingSlotSuggestions,
  resizeTranche,
  type SlotSuggestion,
  type SlotTranche,
  slotPathwayTemplateID,
} from '../../../libs/slotAvailability.ts'
import { cn, generateDurationOptions } from '../../../libs/utils.ts'
import { useAppointmentMutations } from '../../../queries/useAppointment.ts'
import { usePathwayTemplateQueries } from '../../../queries/usePathwayTemplate.ts'
import { usePatientQueries } from '../../../queries/usePatient.tsx'
import { useSlotsInRangeQuery } from '../../../queries/useSlot.ts'
import {
  useSubThematicOptions,
  useSubThematicQueries,
} from '../../../queries/useSubThematic.ts'
import { useThematicQueries } from '../../../queries/useThematic.ts'
import { useAuthStore } from '../../../store/useAuthStore.ts'
import type { Appointment } from '../../../types/appointment.ts'
import type { Slot } from '../../../types/slot.ts'
import type { SubThematic } from '../../../types/thematic.ts'
import { Button } from '../../ui/button.tsx'
import { DatePicker } from '../../ui/datePicker.tsx'
import { FormField } from '../../ui/formField.tsx'
import { TextArea } from '../../ui/input.tsx'
import { Label } from '../../ui/label.tsx'
import {
  Popup,
  PopupBody,
  PopupContent,
  PopupFooter,
  PopupHeader,
  PopupTitle,
  PopupTrigger,
} from '../../ui/popup.tsx'
import { MultiSelect, Select, type SelectOption } from '../../ui/select.tsx'
import { Switch } from '../../ui/switch.tsx'
import { TimePicker } from '../../ui/timePicker.tsx'
import { ToggleGroup, ToggleGroupItem } from '../../ui/toggle-group.tsx'
import { SEGMENT, SEGMENTS } from '../Calendar/barreCalendrier.tsx'

type SearchMode = 'theme' | 'pathway'
const SEARCH_MODE_STORAGE_KEY = 'nouveau-rdv/mode'

const readSearchMode = (): SearchMode => {
  try {
    return localStorage.getItem(SEARCH_MODE_STORAGE_KEY) === 'theme'
      ? 'theme'
      : 'pathway'
  } catch {
    return 'pathway'
  }
}

const SUB_PREFIX = 'sub:'

/** Largeur de la fenêtre de créneaux demandée au serveur, et de chaque extension. */
const RANGE_WEEKS = 4

/**
 * Fenêtre [from, to) demandée au serveur : à partir de la date choisie (jamais
 * avant aujourd'hui), sur `weeks` semaines. `until` est son dernier jour inclus.
 */
const getSlotWindow = (fromDate: Dayjs, weeks: number) => {
  const today = dayjs.utc().startOf('day')
  const from = fromDate.isAfter(today) ? fromDate : today
  const to = from.add(weeks, 'week')
  return {
    from: from.format('YYYY-MM-DD'),
    to: to.format('YYYY-MM-DD'),
    until: to.subtract(1, 'day').format('D MMMM YYYY'),
  }
}

/**
 * Le dernier élargissement, pour la même thématique, n'a rien ajouté.
 * ponytail: une fenêtre vide de RANGE_WEEKS (vacances) suffit à conclure ;
 * changer « À partir du » relance la recherche plus loin.
 */
export const isWindowExhausted = (
  beforeLoad: { thematicID: string; count: number } | null,
  thematicID: string,
  isFetching: boolean,
  count: number,
) =>
  beforeLoad?.thematicID === thematicID &&
  !isFetching &&
  count === beforeLoad.count

interface AddPatientToSlotFormProps {
  trigger?: React.ReactNode
  /** Patient présélectionné, depuis sa fiche. */
  patientID?: string
}

/**
 * Message d'attente à la place de la liste des créneaux — cadre en pointillés
 * pour le distinguer d'un libellé de champ.
 */
const EmptySlotList = ({ children }: { children: React.ReactNode }) => (
  <div className="flex items-center justify-center px-4 py-8 text-sm text-center text-text-light border border-dashed border-border rounded-lg">
    {children}
  </div>
)

type SelectSuggestion = (suggestion: SlotSuggestion, start?: string) => void

type PathwayInfo = { id: string; name: string; color: string }

/**
 * Recherche par parcours (MDS-74) : les modèles de parcours, par identifiant.
 * Présent, il fait afficher sur chaque ligne le parcours et la thématique du
 * créneau, et colore la barre à la couleur du parcours.
 */
const PathwayLookup = createContext<Map<string, PathwayInfo> | null>(null)

const useRowPathway = (slot: Slot) => {
  const lookup = useContext(PathwayLookup)
  const id = slotPathwayTemplateID(slot)
  return lookup && id ? lookup.get(id) : undefined
}

/** Parcours (pastille de sa couleur) et thématique, en tête de ligne. */
const RowPathway = ({ slot }: { slot: Slot }) => {
  const pathway = useRowPathway(slot)
  if (!pathway) {
    return null
  }
  return (
    <span className="flex items-center gap-2 min-w-0">
      <span
        className="shrink-0 rounded border px-1.5 py-px text-[11px] font-bold text-foreground whitespace-nowrap"
        style={{
          borderColor: pathway.color,
          backgroundColor: hexToRGBA(pathway.color, 0.14),
        }}
      >
        {pathway.name}
      </span>
      <span className="text-sm font-semibold text-foreground truncate">
        {slot.slotTemplate?.thematic}
      </span>
    </span>
  )
}

const useRowColor = (slot: Slot) =>
  useRowPathway(slot)?.color ?? slot.slotTemplate?.color ?? '#2563eb'

/** Libellé de capacité d'un créneau découpé en heures : « 3 libres sur 4 ». */
export const getTrancheCapacityLabel = (tranches: SlotTranche[]) => {
  const free = tranches.filter((tranche) => !tranche.taken).length
  return `${free} ${free > 1 ? 'libres' : 'libre'} sur ${tranches.length}`
}

/**
 * Créneau individuel dont la thématique a une durée (MDS-75) : au lieu de la
 * plage entière, les heures de début possibles. Les heures déjà prises restent
 * affichées, barrées, pour qu'on voie pourquoi elles manquent.
 */
const SlotTrancheRow = ({
  suggestion,
  tranches,
  onSelect,
}: {
  suggestion: SlotSuggestion
  tranches: SlotTranche[]
  onSelect: SelectSuggestion
}) => {
  const { slot } = suggestion
  const location = slot.slotTemplate?.location?.name
  const rowColor = useRowColor(slot)
  const minutes = dayjs
    .utc(tranches[0].end)
    .diff(dayjs.utc(tranches[0].start), 'minute')

  return (
    <div className="grid grid-cols-[104px_4px_minmax(0,1fr)_150px_16px] gap-x-3 gap-y-2.5 items-center w-full py-3 pl-4 pr-3.5 border-b border-muted bg-primary-foreground">
      <span className="text-[15px] font-semibold text-foreground tabular-nums">
        {formatSlotRange(slot.startDate, slot.endDate)}
      </span>
      <span
        className="w-1 h-[34px] rounded-full"
        style={{ backgroundColor: rowColor }}
      />
      <span className="flex flex-col gap-0.5 min-w-0">
        <RowPathway slot={slot} />
        <span className="text-sm font-medium text-foreground truncate">
          {formatSoignants(slot)}
          {location && (
            <span className="font-normal text-text-light"> · {location}</span>
          )}
        </span>
        <span className="text-xs text-text-light">
          {`Créneau individuel · ${minutes} min par rendez-vous`}
        </span>
      </span>
      <span className="justify-self-end text-xs font-semibold whitespace-nowrap text-[#15803d]">
        {getTrancheCapacityLabel(tranches)}
      </span>
      <span />
      <fieldset className="col-start-3 col-span-3 flex flex-wrap gap-1.5 m-0 p-0 border-0 min-w-0">
        <legend className="sr-only">
          {`Heures de début, ${formatSlotDate(slot.startDate)} ${formatSlotRange(slot.startDate, slot.endDate)}`}
        </legend>
        {tranches.map((tranche) => {
          const time = dayjs.utc(tranche.start).format('HH:mm')
          return (
            <button
              key={tranche.start}
              type="button"
              disabled={tranche.taken}
              title={tranche.taken ? 'Déjà pris' : `Commencer à ${time}`}
              onClick={() => onSelect(suggestion, tranche.start)}
              className={cn(
                'min-w-16 h-8 px-2.5 rounded-md border text-sm font-semibold tabular-nums transition-colors',
                tranche.taken
                  ? 'cursor-not-allowed border-border bg-[#f8fafc] text-[#94a3b8] line-through'
                  : 'cursor-pointer border-primary-light bg-blue-50 text-primary-dark hover:bg-blue-100',
              )}
            >
              {time}
            </button>
          )
        })}
      </fieldset>
    </div>
  )
}

/** Une ligne de la liste ; complète ou déjà réservée, elle reste visible mais grisée. */
const SlotSuggestionRow = ({
  suggestion,
  onSelect,
}: {
  suggestion: SlotSuggestion
  onSelect: SelectSuggestion
}) => {
  // Rejoindre un rendez-vous collectif existant le modifie (appointment:write).
  const canJoin = useCan('appointment:write')
  const isSelectable =
    !suggestion.alreadyBooked &&
    !suggestion.isFull &&
    (canJoin || !suggestion.joinableAppointmentID)
  const rowColor = useRowColor(suggestion.slot)
  if (isSelectable && suggestion.tranches?.length) {
    return (
      <SlotTrancheRow
        suggestion={suggestion}
        tranches={suggestion.tranches}
        onSelect={onSelect}
      />
    )
  }
  const { slot } = suggestion
  const location = slot.slotTemplate?.location?.name
  const fill = suggestion.isIndividual
    ? 0
    : Math.min(1, suggestion.bookedCount / suggestion.capacity)

  return (
    <button
      type="button"
      onClick={() => onSelect(suggestion)}
      disabled={!isSelectable}
      className={cn(
        'grid grid-cols-[104px_4px_minmax(0,1fr)_150px_16px] gap-3 items-center w-full text-left py-3 pl-4 pr-3.5 border-b border-muted bg-primary-foreground transition-colors',
        isSelectable
          ? 'cursor-pointer hover:bg-[#f8fafc]'
          : 'cursor-not-allowed opacity-55',
      )}
    >
      <span className="text-[15px] font-semibold text-foreground tabular-nums">
        {formatSlotRange(slot.startDate, slot.endDate)}
      </span>
      <span
        className="w-1 h-[34px] rounded-full"
        style={{ backgroundColor: rowColor }}
      />
      <span className="flex flex-col gap-0.5 min-w-0">
        <RowPathway slot={slot} />
        <span className="text-sm font-medium text-foreground truncate">
          {formatSoignants(slot)}
          {location && (
            <span className="font-normal text-text-light"> · {location}</span>
          )}
        </span>
        <span className="text-xs text-text-light">
          {suggestion.isIndividual
            ? 'Créneau individuel : horaire et durée à choisir'
            : 'Séance collective'}
        </span>
      </span>
      <span className="flex flex-col gap-1 items-end">
        <span
          className={cn(
            'text-xs font-semibold whitespace-nowrap',
            isSelectable ? 'text-[#15803d]' : 'text-text-light',
          )}
        >
          {getCapacityLabel(suggestion)}
        </span>
        <span className="w-[110px] h-[5px] rounded-full bg-muted overflow-hidden">
          <span
            className={cn(
              'block h-full',
              suggestion.isFull ? 'bg-[#94a3b8]' : 'bg-primary',
            )}
            style={{ width: `${fill * 100}%` }}
          />
        </span>
      </span>
      {isSelectable ? (
        <ChevronRight className="w-4 h-4 text-[#94a3b8]" />
      ) : (
        <span />
      )}
    </button>
  )
}

/** Parcours de `coverage` qui ont au moins un créneau réservable ce jour-là. */
export const getDayCoverage = (
  group: { suggestions: SlotSuggestion[] },
  coverage: PathwayInfo[],
) =>
  coverage.filter((pathway) =>
    group.suggestions.some(
      (suggestion) =>
        slotPathwayTemplateID(suggestion.slot) === pathway.id &&
        !suggestion.isFull &&
        !suggestion.alreadyBooked,
    ),
  )

const DayCoverage = ({
  fits,
  total,
}: {
  fits: PathwayInfo[]
  total: number
}) => {
  const all = fits.length === total
  return (
    <span
      className={cn(
        'flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold',
        all ? 'bg-green-100 text-[#15803d]' : 'bg-muted text-text-light',
      )}
    >
      {all && <Check className="w-3 h-3" />}
      {all
        ? 'Tous les parcours ce jour'
        : fits.length === 0
          ? 'Complet'
          : `${fits.map((pathway) => pathway.name).join(' + ')} seulement`}
    </span>
  )
}

/** Créneaux groupés par jour (en-tête collant), puis « Charger plus ». */
export const SlotList = ({
  isReady,
  suggestions,
  until,
  hasMore,
  isLoading,
  onSelect,
  onLoadMore,
  coverage = [],
  allOnly = false,
  notReadyText = 'Sélectionnez un patient et une thématique pour voir les créneaux à venir.',
}: {
  isReady: boolean
  suggestions: SlotSuggestion[]
  until: string
  hasMore: boolean
  isLoading: boolean
  onSelect: SelectSuggestion
  onLoadMore: () => void
  /** Parcours cherchés (MDS-74) : chaque jour dit lesquels y ont une place. */
  coverage?: PathwayInfo[]
  /** Ne garder que les jours où tous les parcours de `coverage` ont une place. */
  allOnly?: boolean
  notReadyText?: string
}) => {
  const days = groupSuggestionsByDay(suggestions)
    .map((group) => ({ ...group, fits: getDayCoverage(group, coverage) }))
    .filter((group) => !allOnly || group.fits.length === coverage.length)
  if (!isReady) {
    return <EmptySlotList>{notReadyText}</EmptySlotList>
  }
  if (suggestions.length === 0 && !hasMore) {
    return (
      <EmptySlotList>
        Aucun créneau à partir de cette date pour cette thématique.
      </EmptySlotList>
    )
  }
  return (
    <div className="flex-1 min-h-0 overflow-auto border border-border rounded-[10px]">
      {days.map((group) => (
        <section key={group.day}>
          <h3 className="sticky top-0 z-[1] flex items-center justify-between gap-2.5 px-4 py-2 m-0 bg-[#f8fafc] border-b border-border text-[13px] font-semibold text-text-dark">
            {formatSlotDate(group.suggestions[0].slot.startDate)}
            {coverage.length > 1 && (
              <DayCoverage fits={group.fits} total={coverage.length} />
            )}
          </h3>
          {group.suggestions.map((suggestion) => (
            <SlotSuggestionRow
              key={suggestion.slot.id}
              suggestion={suggestion}
              onSelect={onSelect}
            />
          ))}
        </section>
      ))}
      {days.length === 0 && (
        <div className="px-4 py-8 text-sm text-center text-text-light">
          {suggestions.length === 0
            ? `Aucun créneau d'ici le ${until}.`
            : `Aucun jour où tous les parcours ont une place d'ici le ${until}.`}
        </div>
      )}
      {hasMore ? (
        <button
          type="button"
          onClick={onLoadMore}
          disabled={isLoading}
          className="flex items-center justify-center gap-2 w-full h-11 cursor-pointer text-sm font-semibold text-primary hover:bg-[#f8fafc] disabled:cursor-wait disabled:opacity-60"
        >
          <ChevronsDown className="w-4 h-4" />
          {isLoading ? 'Chargement…' : 'Charger plus de créneaux'}
        </button>
      ) : (
        <div className="flex items-center justify-center h-11 text-[13px] text-text-light">
          Aucun autre créneau pour cette thématique
        </div>
      )}
    </div>
  )
}

/** Indicateur « ① Créneau — ② Détails », piloté par l'étape courante. */
const StepIndicator = ({ step }: { step: number }) => (
  <ol className="flex items-center gap-2 mt-1 ml-11 text-[13px]">
    {['Créneau', 'Détails'].map((label, index) => {
      const n = index + 1
      const isActive = step === n
      const isDone = step > n
      return (
        <li
          key={label}
          aria-current={isActive ? 'step' : undefined}
          className="flex items-center gap-2"
        >
          {index > 0 && <span className="w-5 h-px bg-[#cbd5e1]" />}
          <span
            className={cn(
              'flex items-center gap-1.5',
              isActive && 'font-semibold text-foreground',
              isDone && 'text-foreground',
              !isActive && !isDone && 'text-[#94a3b8]',
            )}
          >
            <span
              className={cn(
                'flex items-center justify-center w-[18px] h-[18px] rounded-full text-[11px] font-bold',
                isActive && 'bg-primary text-white',
                isDone && 'bg-green-600 text-white',
                !isActive && !isDone && 'bg-border text-text-light',
              )}
            >
              {isDone ? '✓' : n}
            </span>
            {label}
          </span>
        </li>
      )
    })}
  </ol>
)

const formatSlotDate = (date: string) =>
  dayjs
    .utc(date)
    .format('dddd D MMMM')
    .replace(/^./, (c) => c.toUpperCase())

const formatSlotRange = (start: string, end: string) =>
  `${dayjs.utc(start).format('HH:mm')} – ${dayjs.utc(end).format('HH:mm')}`

const formatSlotPlace = (slot: Slot) =>
  [formatSoignants(slot), slot.slotTemplate?.location?.name]
    .filter(Boolean)
    .join(' · ')

/** Suggestions consécutives d'un même jour (UTC), dans l'ordre reçu. */
export const groupSuggestionsByDay = (suggestions: SlotSuggestion[]) => {
  const days: { day: string; suggestions: SlotSuggestion[] }[] = []
  for (const suggestion of suggestions) {
    const day = dayjs.utc(suggestion.slot.startDate).format('YYYY-MM-DD')
    const last = days.at(-1)
    if (last?.day === day) {
      last.suggestions.push(suggestion)
    } else {
      days.push({ day, suggestions: [suggestion] })
    }
  }
  return days
}

const formatSoignants = (slot: Slot) =>
  slot.slotTemplate?.soignants?.length
    ? slot.slotTemplate.soignants.map((soignant) => soignant.name).join(', ')
    : 'Aucun soignant associé'

/** Horaire du rendez-vous créé : la tranche retenue, sinon l'heure et la durée saisies (individuel), sinon le créneau entier. */
const getAppointmentRange = (
  selected: SlotSuggestion,
  tranche: FreeInterval | undefined,
  startTime: Dayjs,
  duration: string,
) => {
  if (tranche) {
    return { start: dayjs.utc(tranche.start), end: dayjs.utc(tranche.end) }
  }
  if (selected.isIndividual) {
    return {
      start: startTime,
      end: startTime.add(Number.parseInt(duration, 10), 'minute'),
    }
  }
  return {
    start: dayjs.utc(selected.slot.startDate),
    end: dayjs.utc(selected.slot.endDate),
  }
}

// L'horaire du rendez-vous qui sera créé, pas celui du créneau.
const formatBookedRange = (...args: Parameters<typeof getAppointmentRange>) => {
  const { start, end } = getAppointmentRange(...args)
  return formatSlotRange(start.toISOString(), end.toISOString())
}

const roundDownToStep = (minutes: number) =>
  Math.max(15, Math.floor(minutes / 15) * 15)

/**
 * Valeurs par défaut d'heure et de durée pour un créneau choisi :
 * on rejoint le rendez-vous collectif existant s'il y en a un, sinon on
 * propose l'intervalle libre (individuel) ou le créneau entier (collectif
 * vide).
 */
const getSuggestionDefaults = (
  suggestion: SlotSuggestion,
  thematicDuration?: number | null,
) => {
  const { slot, isIndividual, freeInterval, joinableAppointmentID } = suggestion

  if (joinableAppointmentID) {
    // On rejoint un rendez-vous collectif existant : ses valeurs font foi.
    const existing = slot.appointments?.find(
      (appointment) => appointment.id === joinableAppointmentID,
    )
    return {
      startTime: dayjs.utc(existing?.startDate ?? slot.startDate),
      duration: roundDownToStep(
        dayjs
          .utc(existing?.endDate ?? slot.endDate)
          .diff(dayjs.utc(existing?.startDate ?? slot.startDate), 'minute'),
      ).toString(),
    }
  }

  if (isIndividual && freeInterval) {
    const intervalStart = dayjs.utc(freeInterval.start)
    const intervalMinutes = dayjs
      .utc(freeInterval.end)
      .diff(intervalStart, 'minute')
    const defaultDuration =
      thematicDuration && thematicDuration <= intervalMinutes
        ? thematicDuration
        : intervalMinutes

    return {
      startTime: intervalStart,
      duration: roundDownToStep(defaultDuration).toString(),
    }
  }

  // Créneau collectif encore vide : le rendez-vous occupe tout le créneau.
  return {
    startTime: dayjs.utc(slot.startDate),
    duration: roundDownToStep(
      dayjs.utc(slot.endDate).diff(dayjs.utc(slot.startDate), 'minute'),
    ).toString(),
  }
}

export const getCapacityLabel = (suggestion: SlotSuggestion) => {
  if (suggestion.alreadyBooked) {
    return 'Déjà inscrit·e'
  }
  if (suggestion.isFull) {
    return 'Complet'
  }
  if (suggestion.isIndividual) {
    return 'Individuel · libre'
  }
  const free = suggestion.capacity - suggestion.bookedCount
  return `${free} ${free > 1 ? 'places libres' : 'place libre'} sur ${suggestion.capacity}`
}

/**
 * Inscriptions existantes d'un rendez-vous collectif, mises en forme pour la
 * charge utile d'`updateAppointment` — inchangées, prêtes à recevoir le
 * nouveau patient.
 */
const buildExistingAppointmentPatients = (appointment: Appointment) =>
  (appointment.appointmentPatients ?? []).map((appointmentPatient) => ({
    id: appointmentPatient.id,
    patientID: appointmentPatient.patient.id,
    accompanying: appointmentPatient.accompanying,
    status: appointmentPatient.status,
    rejectionReason: appointmentPatient.rejectionReason,
    transmissionNotes: appointmentPatient.transmissionNotes,
  }))

/**
 * Ramène une durée sélectionnée à la plus grande option encore disponible
 * quand elle ne figure plus dans la liste (l'heure de début a avancé et a
 * raccourci l'intervalle restant).
 */
const clampDurationToOptions = (
  duration: string,
  options: SelectOption[],
): string => {
  if (!options.length || options.some((option) => option.value === duration)) {
    return duration
  }
  return String(options[options.length - 1].value)
}

/**
 * Bornes de l'intervalle libre d'un créneau individuel sélectionné, pour
 * contraindre le TimePicker (`minTime`/`maxTime`) — absentes pour un créneau
 * collectif ou tant qu'aucun créneau n'est sélectionné.
 */
const getFreeIntervalBounds = (
  selected: SlotSuggestion | null,
): { freeInterval?: FreeInterval; minTime?: Dayjs; maxTime?: Dayjs } => {
  const freeInterval = selected?.isIndividual
    ? selected.freeInterval
    : undefined

  if (!freeInterval) {
    return {}
  }

  return {
    freeInterval,
    minTime: dayjs.utc(freeInterval.start),
    maxTime: dayjs.utc(freeInterval.end),
  }
}

/**
 * Rendez-vous collectif ciblé par `handleConfirm`, relu depuis les données
 * vivantes du cache (`slots`) plutôt que depuis l'instantané `selected` pris
 * à l'étape 1 — évite de supprimer silencieusement une inscription posée
 * entre-temps par quelqu'un d'autre.
 */
const resolveLiveJoinTarget = (
  slots: Slot[] | undefined,
  selected: SlotSuggestion,
): Appointment | undefined => {
  const liveSlot = slots?.find((slot) => slot.id === selected.slot.id)
  return liveSlot?.appointments?.find(
    (appointment) => appointment.id === selected.joinableAppointmentID,
  )
}

/**
 * Charge utile d'`updateAppointment` pour rejoindre un rendez-vous collectif
 * existant : on conserve sa thématique telle quelle (pas de repli
 * sur celle choisie dans la popup), et toutes ses inscriptions existantes.
 */
const buildJoinPayload = (
  target: Appointment,
  patientID: string,
  transmissionNotes?: string,
) => ({
  id: target.id,
  appointmentPatients: [
    ...buildExistingAppointmentPatients(target),
    { patientID, transmissionNotes },
  ],
})

/** Créneau individuel découpé en tranches : on choisit la tranche, puis sa durée par pas de 15 min. Sans tranches, les champs libres (`children`). */
function TrancheTimeFields({
  tranches,
  tranche,
  onStartChange,
  durationOptions,
  onDurationChange,
  children,
}: {
  tranches?: FreeInterval[]
  tranche?: FreeInterval
  onStartChange: (value: Dayjs) => void
  durationOptions: SelectOption[]
  onDurationChange: (minutes: number) => void
  children: React.ReactNode
}) {
  if (!tranches) {
    return children
  }
  const minutes = tranche
    ? dayjs.utc(tranche.end).diff(dayjs.utc(tranche.start), 'minute')
    : 0
  return (
    <>
      <FormField>
        <Label>Début</Label>
        {tranches.length === 0 ? (
          <span className="text-sm text-destructive h-9 flex items-center">
            Aucune tranche libre
          </span>
        ) : (
          <Select
            options={tranches.map((t) => ({
              value: t.start,
              label: dayjs.utc(t.start).format('HH:mm'),
            }))}
            value={tranche?.start}
            onValueChange={(value) => onStartChange(dayjs.utc(value))}
            clearable={false}
          />
        )}
      </FormField>
      <FormField>
        <Label htmlFor="appointment-duration">Durée</Label>
        <Select
          id="appointment-duration"
          options={durationOptions}
          value={String(minutes)}
          onValueChange={(value) => onDurationChange(Number(value))}
          disabled={!tranche}
          clearable={false}
        />
      </FormField>
    </>
  )
}

/**
 * Recherche des créneaux (MDS-74) : par une thématique, comme avant, ou par un
 * ou plusieurs parcours. Le dernier mode choisi est retenu d'une ouverture à
 * l'autre.
 */
function useSlotSearch({
  slots,
  thematicID,
  patientID,
  fromDate,
  thematics,
  subThematic,
}: {
  slots: Slot[] | undefined
  thematicID: string
  patientID: string
  fromDate: Dayjs
  thematics: { id: string; duration?: number | null }[] | undefined
  // Sous-thématique cherchée : créneaux de ses thématiques, découpés à sa durée.
  subThematic?: SubThematic
}) {
  const [searchMode, setSearchMode] = useState<SearchMode>(readSearchMode)
  const [pathwayIDs, setPathwayIDs] = useState<string[]>([])
  const [allPathwaysOnly, setAllPathwaysOnly] = useState(false)
  const { pathwayTemplates } = usePathwayTemplateQueries()

  const pathwayLookup = useMemo(
    () =>
      new Map(
        (pathwayTemplates ?? []).map(({ id, name, color }) => [
          id,
          { id, name, color },
        ]),
      ),
    [pathwayTemplates],
  )
  const pathwayOptions = useMemo(
    () =>
      [...pathwayLookup.values()]
        .map(({ id, name, color }) => ({ value: id, label: name, color }))
        .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    [pathwayLookup],
  )
  const selectedPathways = pathwayIDs
    .map((id) => pathwayLookup.get(id))
    .filter((pathway): pathway is PathwayInfo => !!pathway)

  const byPathway = searchMode === 'pathway'
  // Clé de la recherche en cours, pour savoir si « Charger plus » a épuisé la fenêtre.
  const searchKey = byPathway ? [...pathwayIDs].sort().join(',') : thematicID

  const suggestions = useMemo(() => {
    const durationOf = (id?: string | null) =>
      thematics?.find((thematic) => thematic.id === id)?.duration
    return byPathway
      ? getUpcomingSlotSuggestions(
          slots,
          pathwayIDs.length
            ? (slot) => pathwayIDs.includes(slotPathwayTemplateID(slot) ?? '')
            : '',
          patientID,
          fromDate.toISOString(),
          Number.POSITIVE_INFINITY,
          // Plusieurs thématiques se côtoient : chaque créneau a la sienne.
          (slot) => durationOf(slot.slotTemplate?.thematicId),
        )
      : getUpcomingSlotSuggestions(
          slots,
          subThematic
            ? (slot) =>
                subThematic.thematics.some(
                  (t) => t.id === slot.slotTemplate?.thematicId,
                )
            : thematicID,
          patientID,
          fromDate.toISOString(),
          Number.POSITIVE_INFINITY,
          subThematic?.duration ?? durationOf(thematicID),
        )
  }, [
    slots,
    byPathway,
    pathwayIDs,
    thematicID,
    patientID,
    fromDate,
    thematics,
    subThematic,
  ])
  const handleSearchModeChange = (mode: SearchMode) => {
    setSearchMode(mode)
    setAllPathwaysOnly(false)
    try {
      localStorage.setItem(SEARCH_MODE_STORAGE_KEY, mode)
    } catch {
      // Stockage indisponible : le choix vaut pour cette ouverture seulement.
    }
  }

  // Par parcours ou par sous-thématique, la thématique est celle du créneau (MDS-74).
  const thematicOf = (slot?: Slot) =>
    byPathway || subThematic
      ? (slot?.slotTemplate?.thematicId ?? '')
      : thematicID
  const isReady =
    !!patientID && (byPathway ? pathwayIDs.length > 0 : !!thematicID)

  return {
    thematicOf,
    isReady,
    searchMode,
    byPathway,
    pathwayIDs,
    setPathwayIDs,
    allPathwaysOnly,
    setAllPathwaysOnly,
    pathwayLookup,
    pathwayOptions,
    selectedPathways,
    searchKey,
    suggestions,
    handleSearchModeChange,
  }
}

type SlotSearch = ReturnType<typeof useSlotSearch>

const SearchModeToggle = ({
  value,
  onChange,
}: {
  value: SearchMode
  onChange: (mode: SearchMode) => void
}) => (
  <div className="flex items-center gap-3 mb-3">
    <span className="text-sm font-medium text-text-dark">Chercher par</span>
    <ToggleGroup
      aria-label="Chercher par"
      className={SEGMENTS}
      value={value}
      onValueChange={(next) => next && onChange(next as SearchMode)}
    >
      <ToggleGroupItem value="theme" className={cn(SEGMENT, 'h-[30px]')}>
        Une thématique
      </ToggleGroupItem>
      <ToggleGroupItem value="pathway" className={cn(SEGMENT, 'h-[30px]')}>
        Un ou plusieurs parcours
      </ToggleGroupItem>
    </ToggleGroup>
  </div>
)

/** Le champ thématique (`children`), ou la liste à cocher des parcours, avec recherche. */
const SearchCriterion = ({
  search,
  children,
}: {
  search: SlotSearch
  children: React.ReactNode
}) =>
  search.byPathway ? (
    <FormField>
      <Label>Parcours</Label>
      <MultiSelect
        options={search.pathwayOptions}
        value={search.pathwayIDs}
        onChange={search.setPathwayIDs}
        placeholder="Sélectionnez un ou plusieurs parcours"
        emptyMessage="Aucun parcours"
      />
    </FormField>
  ) : (
    children
  )

/** Plusieurs parcours : la bascule « tous les parcours » ; sinon, l'aide habituelle. */
const ListHint = ({ search }: { search: SlotSearch }) =>
  search.byPathway && search.selectedPathways.length > 1 ? (
    <span className="flex items-center gap-2 text-[13px] text-text-dark">
      <Switch
        id="tous-les-parcours"
        checked={search.allPathwaysOnly}
        onCheckedChange={search.setAllPathwaysOnly}
      />
      <label htmlFor="tous-les-parcours" className="cursor-pointer">
        Jours où tous les parcours ont une place
      </label>
    </span>
  ) : (
    <span className="text-xs text-text-light">
      Cliquez sur un créneau ou une heure pour continuer
    </span>
  )

const SearchSlotList = ({
  search,
  ...props
}: { search: SlotSearch } & Pick<
  React.ComponentProps<typeof SlotList>,
  'until' | 'hasMore' | 'isLoading' | 'onSelect' | 'onLoadMore'
>) => {
  const { byPathway, selectedPathways } = search
  return (
    <PathwayLookup.Provider value={byPathway ? search.pathwayLookup : null}>
      <SlotList
        {...props}
        isReady={search.isReady}
        suggestions={search.suggestions}
        coverage={byPathway ? selectedPathways : []}
        allOnly={search.allPathwaysOnly && selectedPathways.length > 1}
        notReadyText={
          byPathway
            ? 'Sélectionnez un patient et un ou plusieurs parcours pour voir les créneaux à venir.'
            : undefined
        }
      />
    </PathwayLookup.Provider>
  )
}

function AddPatientToSlotForm({
  trigger,
  patientID,
}: AddPatientToSlotFormProps) {
  const [open, setOpen] = useState(false)
  const canCreate = useCan('appointment:create')

  if (!canCreate) {
    return null
  }

  return (
    <Popup modal open={open} onOpenChange={setOpen}>
      <PopupTrigger asChild>
        {trigger ?? (
          <Button
            type="button"
            variant="gradient"
            className="w-full"
            onClick={() => setOpen(true)}
          >
            Nouveau rendez-vous
          </Button>
        )}
      </PopupTrigger>

      <PopupContent size="lg" className="w-[720px] h-[820px]">
        {/* Les hooks de données (créneaux, patients, thématiques) ne se
        montent qu'à l'ouverture de la popup, pas au chargement de la page. */}
        {open && (
          <AddPatientToSlotContent
            initialPatientID={patientID}
            onClose={() => setOpen(false)}
          />
        )}
      </PopupContent>
    </Popup>
  )
}

interface AddPatientToSlotContentProps {
  initialPatientID?: string
  onClose: () => void
}

/** Création impossible : plus aucune tranche libre, ou notes obligatoires manquantes. */
export const isCreationBlocked = (
  noFreeTranche: boolean | undefined,
  notesRequired: boolean,
  note: string,
) => !!noFreeTranche || (notesRequired && !note.trim())

/** Notes exigées si le parcours du créneau les rend obligatoires (et qu'on peut en écrire). */
const useNotesRequired = (selected: SlotSuggestion | null) => {
  const canWriteClinical = useCan('clinical:write')
  const { pathwayTemplates } = usePathwayTemplateQueries()
  if (!canWriteClinical || !selected) {
    return false
  }
  const id = slotPathwayTemplateID(selected.slot)
  return !!pathwayTemplates?.find((template) => template.id === id)
    ?.transmissionNotesRequired
}

/** Tranche proposée dont on retouche la durée par pas de 15 min, oubliée dès qu'on change de début. */
function useResizableTranche(
  slot: Slot | undefined,
  proposed: FreeInterval | undefined,
) {
  const [override, setOverride] = useState<{
    start: string
    minutes: number
  }>()
  const tranche = resizeTranche(proposed, override)
  return {
    tranche,
    durationOptions:
      slot && tranche
        ? generateDurationOptions(
            tranche.start,
            freeIntervalEnd(slot, tranche.start),
          )
        : [],
    setMinutes: (minutes: number) =>
      proposed && setOverride({ start: proposed.start, minutes }),
  }
}

function AddPatientToSlotContent({
  initialPatientID,
  onClose,
}: AddPatientToSlotContentProps) {
  // État d'interface : la navigation de l'assistant, le créneau retenu et le
  // filtre de recherche ne sont pas des valeurs envoyées au serveur.
  const [step, setStep] = useState(1)
  const [selected, setSelected] = useState<SlotSuggestion | null>(null)
  const [fromDate, setFromDate] = useState<Dayjs>(dayjs.utc().startOf('day'))
  // Fenêtre bornée côté serveur, élargie de RANGE_WEEKS à chaque « Charger plus ».
  const [weeks, setWeeks] = useState(RANGE_WEEKS)
  // Nombre de créneaux avant le dernier élargissement, par thématique : s'il
  // n'a rien ajouté, on considère qu'il n'y a plus rien à charger.
  const [beforeLoad, setBeforeLoad] = useState<{
    thematicID: string
    count: number
  } | null>(null)

  const { toast } = useToast()
  const navigate = useNavigate()
  const { createAppointment, updateAppointment } = useAppointmentMutations()

  // Seuls les créneaux à venir à partir de la date de recherche sont proposés.
  const upcomingRange = useMemo(
    () => getSlotWindow(fromDate, weeks),
    [fromDate, weeks],
  )
  const { slots, isFetching } = useSlotsInRangeQuery(upcomingRange)
  const { patients } = usePatientQueries()
  const { thematics } = useThematicQueries()
  const { subThematics } = useSubThematicQueries()

  // `useAppForm` réapplique ses options à chaque rendu : des valeurs par défaut
  // recréées à chaque fois (ici un Dayjs, donc une nouvelle identité) le font
  // boucler à l'infini. On ne les construit qu'une fois.
  const [defaultValues] = useState(() => ({
    patientID: initialPatientID ?? '',
    thematicID: '',
    subThematicID: '',
    startTime: dayjs.utc(),
    duration: '',
    type: '',
    note: '',
  }))

  const form = useAppForm({
    defaultValues,
    onSubmit: ({ value }) => handleConfirm(value),
  })

  const patientID = useStore(form.store, (state) => state.values.patientID)
  const thematicID = useStore(form.store, (state) => state.values.thematicID)
  const startTime = useStore(form.store, (state) => state.values.startTime)
  const duration = useStore(form.store, (state) => state.values.duration)
  const note = useStore(form.store, (state) => state.values.note)
  // Le back retire les notes de transmission pour qui n'a pas ce droit.
  const canWriteClinical = useCan('clinical:write')

  const patientOptions = useMemo(
    () =>
      (patients ?? [])
        .map((patient) => ({
          value: patient.id,
          label: `${patient.lastName} ${patient.firstName}`,
          sortKey: `${patient.lastName} ${patient.firstName}`,
        }))
        .sort((a, b) => a.sortKey.localeCompare(b.sortKey, 'fr'))
        .map(({ value, label }) => ({ value, label })),
    [patients],
  )

  // Deux groupes titrés, durée à droite : un nom long ne la coupe plus.
  const thematicOptions = useMemo(() => {
    const byName = (a: { label: string }, b: { label: string }) =>
      a.label.localeCompare(b.label, 'fr')
    return [
      ...(thematics ?? [])
        .filter((thematic) => !thematic.internal)
        .map((thematic) => ({
          value: thematic.id,
          label: thematic.name,
          hint: thematic.duration ? `${thematic.duration} min` : undefined,
          group: 'Thématiques',
        }))
        .sort(byName),
      ...(subThematics ?? [])
        .map((sub) => ({
          value: `${SUB_PREFIX}${sub.id}`,
          label: sub.name,
          hint: `${sub.duration} min`,
          group: 'Sous-thématiques',
        }))
        .sort(byName),
    ]
  }, [thematics, subThematics])
  // Une sous-thématique se cherche comme une thématique, préfixée pour les distinguer.
  const searchedSub = subThematics?.find(
    (sub) => `${SUB_PREFIX}${sub.id}` === thematicID,
  )

  const search = useSlotSearch({
    slots,
    thematicID,
    patientID,
    fromDate,
    thematics,
    subThematic: searchedSub,
  })
  const { suggestions, searchKey } = search
  const hasMore = !isWindowExhausted(
    beforeLoad,
    searchKey,
    isFetching,
    suggestions.length,
  )
  const handleLoadMore = () => {
    setBeforeLoad({ thematicID: searchKey, count: suggestions.length })
    setWeeks((current) => current + RANGE_WEEKS)
  }
  const freeCount = suggestions.filter(
    (suggestion) => !suggestion.isFull && !suggestion.alreadyBooked,
  ).length

  const selectedPatient = patients?.find((patient) => patient.id === patientID)
  // Par parcours, la thématique est celle du créneau retenu (MDS-74).
  const effectiveThematicID = search.thematicOf(selected?.slot)
  const selectedThematic = thematics?.find(
    (thematic) => thematic.id === effectiveThematicID,
  )
  const subThematicID = useStore(
    form.store,
    (state) => state.values.subThematicID,
  )
  // La sous-thématique retenue à l'étape 2 découpe le créneau à sa durée.
  const selectedSub = subThematics?.find((sub) => sub.id === subThematicID)
  const subThematicOptions = useSubThematicOptions(effectiveThematicID)

  const joinedAppointment = selected?.joinableAppointmentID
    ? selected.slot.appointments?.find(
        (appointment) => appointment.id === selected.joinableAppointmentID,
      )
    : undefined

  const isJoining = !!joinedAppointment
  const areTimeFieldsDisabled = isJoining || !selected?.isIndividual

  // Individuel : débuts calés sur des tranches de la durée de la thématique (MDS-77).
  const {
    tranches,
    tranche: proposedTranche,
    noFreeTranche,
  } = getTrancheChoice(
    selected?.slot,
    [selectedSub?.duration, selectedThematic?.duration],
    startTime,
  )
  const {
    tranche,
    durationOptions: trancheDurationOptions,
    setMinutes: setTrancheMinutes,
  } = useResizableTranche(selected?.slot, proposedTranche)
  const notesRequired = useNotesRequired(selected)
  const isBlocked = isCreationBlocked(noFreeTranche, notesRequired, note)

  const {
    freeInterval: individualFreeInterval,
    minTime,
    maxTime,
  } = useMemo(() => getFreeIntervalBounds(selected), [selected])

  const durationOptions = useMemo(() => {
    if (!selected) {
      return []
    }
    if (individualFreeInterval) {
      return generateDurationOptions(
        startTime.toISOString(),
        individualFreeInterval.end,
      )
    }
    return generateDurationOptions(
      selected.slot.startDate,
      selected.slot.endDate,
    )
  }, [selected, individualFreeInterval, startTime])

  // `start` : l'heure cliquée à l'étape 1 sur un créneau découpé (MDS-75).
  const handleSelectSuggestion = (
    suggestion: SlotSuggestion,
    start?: string,
  ) => {
    if (suggestion.alreadyBooked || suggestion.isFull) {
      return
    }

    const suggestionThematicID = search.thematicOf(suggestion.slot)
    const defaults = getSuggestionDefaults(
      suggestion,
      searchedSub?.duration ??
        thematics?.find((thematic) => thematic.id === suggestionThematicID)
          ?.duration,
    )
    form.setFieldValue(
      'startTime',
      start ? dayjs.utc(start) : defaults.startTime,
    )
    form.setFieldValue('duration', defaults.duration)
    form.setFieldValue('type', '')
    form.setFieldValue('note', '')
    // Préremplie avec la sous-thématique cherchée ; facultative sinon.
    form.setFieldValue('subThematicID', searchedSub?.id ?? '')

    setSelected(suggestion)
    setStep(2)
  }

  const handleStartTimeChange = (value: Dayjs) => {
    form.setFieldValue('startTime', value)

    if (!individualFreeInterval) {
      return
    }

    const nextOptions = generateDurationOptions(
      value.toISOString(),
      individualFreeInterval.end,
    )
    form.setFieldValue('duration', (current) =>
      clampDurationToOptions(current, nextOptions),
    )
  }

  const handleBack = () => {
    setSelected(null)
    setStep(1)
  }

  function handleConfirm(value: {
    patientID: string
    thematicID: string
    startTime: Dayjs
    subThematicID: string
    duration: string
    type: string
    note: string
  }) {
    if (!selected || !value.patientID || isBlocked) {
      return
    }
    const transmissionNotes = value.note.trim() || undefined

    // L'agenda montre le rendez-vous visé (`rdv`) malgré ses filtres, surligné et à l'écran.
    const booked = (appointmentId: string) => {
      const day = dayjs.utc(selected.slot.startDate).startOf('day')
      onClose()
      const { establishmentId, serviceId } =
        useAuthStore.getState().context ?? {}
      if (establishmentId && serviceId) {
        navigate({
          to: '/e/$establishmentId/s/$serviceId/agenda',
          params: { establishmentId, serviceId },
          search: { date: day.format('YYYY-MM-DD'), rdv: appointmentId },
        })
      }
    }

    if (selected.joinableAppointmentID) {
      const target = resolveLiveJoinTarget(slots, selected)

      if (!target) {
        toast({
          title: "Ce rendez-vous n'est plus disponible",
          severity: TOAST_SEVERITY.WARNING,
        })
        handleBack()
        return
      }

      updateAppointment.mutate(
        buildJoinPayload(target, value.patientID, transmissionNotes),
        {
          onSuccess: () => booked(target.id),
        },
      )
      return
    }

    const { start, end } = getAppointmentRange(
      selected,
      tranche,
      value.startTime,
      value.duration,
    )

    createAppointment.mutate(
      {
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        slotID: selected.slot.id,
        subThematicId: value.subThematicID,
        type: value.type || null,
        patientIDs: [value.patientID],
        transmissionNotes,
      },
      { onSuccess: (appointment) => booked(appointment.id) },
    )
  }

  const timeFields = (
    <TrancheTimeFields
      tranches={tranches}
      tranche={tranche}
      onStartChange={(value) => form.setFieldValue('startTime', value)}
      durationOptions={trancheDurationOptions}
      onDurationChange={setTrancheMinutes}
    >
      <FormField>
        <Label>Début</Label>
        <TimePicker
          value={startTime}
          onChange={(time) => handleStartTimeChange(time ?? dayjs.utc())}
          minTime={minTime}
          maxTime={maxTime}
        />
      </FormField>
      <form.Subscribe selector={(state) => state.values.duration}>
        {(duration) => (
          <FormField>
            <Label htmlFor="appointment-duration">Durée</Label>
            <Select
              id="appointment-duration"
              options={durationOptions}
              value={duration}
              onValueChange={(next) => form.setFieldValue('duration', next)}
              clearable={false}
            />
          </FormField>
        )}
      </form.Subscribe>
    </TrancheTimeFields>
  )

  const subThematicTypeFields = (
    <div className="grid grid-cols-2 gap-3">
      <form.AppField name="subThematicID">
        {(field) => (
          <field.Select
            label="Sous-thématique"
            options={subThematicOptions}
            searchable
          />
        )}
      </form.AppField>
      <form.AppField name="type">
        {(field) => (
          <field.Select
            label="Type"
            options={APPOINTMENT_TYPE_OPTIONS}
            placeholder="Non renseigné"
          />
        )}
      </form.AppField>
    </div>
  )

  const patientLabel = selectedPatient
    ? `${selectedPatient.lastName} ${selectedPatient.firstName}`
    : ''

  return (
    <>
      <PopupHeader className="py-[18px]">
        <PopupTitle icon={CalendarPlus}>
          Ajouter un patient à un rendez-vous
        </PopupTitle>
        <StepIndicator step={step} />
      </PopupHeader>

      {step === 1 && (
        <PopupBody className="flex flex-col pt-5 pb-0">
          <SearchModeToggle
            value={search.searchMode}
            onChange={search.handleSearchModeChange}
          />
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_150px] gap-3">
            <form.AppField name="patientID">
              {(field) => (
                <field.Select
                  label="Patient"
                  options={patientOptions}
                  searchable
                  placeholder="Sélectionnez un patient"
                />
              )}
            </form.AppField>

            <SearchCriterion search={search}>
              <form.AppField name="thematicID">
                {(field) => (
                  <field.Select
                    label="Thématique ou sous-thématique"
                    options={thematicOptions}
                    searchable
                    placeholder="Sélectionnez une thématique"
                  />
                )}
              </form.AppField>
            </SearchCriterion>

            <FormField>
              <Label>À partir du</Label>
              <DatePicker
                value={fromDate}
                // Pendant la saisie au clavier, le champ émet des dates
                // incomplètes donc invalides : les ignorer, sinon le rendu
                // suivant casse sur `toISOString()`.
                onChange={(value) => {
                  if (value?.isValid()) {
                    setFromDate(value.startOf('day'))
                    setWeeks(RANGE_WEEKS)
                    setBeforeLoad(null)
                  }
                }}
                minDate={dayjs.utc().startOf('day')}
              />
            </FormField>
          </div>

          <div className="flex items-baseline justify-between mt-3.5 mb-2.5">
            <span className="text-[15px] font-semibold text-foreground">
              Créneaux disponibles{' '}
              <span className="font-normal text-text-light">({freeCount})</span>
            </span>
            <ListHint search={search} />
          </div>

          <SearchSlotList
            search={search}
            until={upcomingRange.until}
            hasMore={hasMore}
            isLoading={isFetching}
            onSelect={handleSelectSuggestion}
            onLoadMore={handleLoadMore}
          />
        </PopupBody>
      )}

      {step === 2 && selected && (
        <PopupBody className="flex flex-col gap-4 pt-5">
          <div className="flex gap-3.5 px-4 py-3.5 border border-border rounded-[10px] bg-[#f8fafc]">
            <span
              className="w-1 rounded-full shrink-0"
              style={{
                backgroundColor: selected.slot.slotTemplate?.color ?? '#2563eb',
              }}
            />
            <div className="flex flex-col flex-1 gap-1 min-w-0">
              <span className="text-base font-semibold text-foreground">
                {`${formatSlotDate(selected.slot.startDate)} · ${formatBookedRange(selected, tranche, startTime, duration)}`}
              </span>
              <span className="text-sm text-text-dark">
                {formatSlotPlace(selected.slot)}
              </span>
              <span className="text-[13px] text-text-light">
                {`${patientLabel} · ${selectedThematic?.name ?? ''}`}
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={handleBack}
              className="self-start h-[30px] px-2.5 text-[13px]"
            >
              Changer
            </Button>
          </div>

          {isJoining && (
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-blue-50 text-sm text-blue-800">
              <Users className="w-4 h-4 shrink-0" />
              <span>
                {`Rejoint un rendez-vous existant (${selected.bookedCount}/${selected.capacity} patients).`}
              </span>
            </div>
          )}

          {/* Sur un créneau collectif, l'horaire est celui du créneau : seuls
          les créneaux individuels exposent début et durée. */}
          {!areTimeFieldsDisabled && (
            <>
              {subThematicTypeFields}
              <div className="grid grid-cols-2 gap-3">{timeFields}</div>
            </>
          )}

          {/* Collectif encore vide : restent la sous-thématique et le type. */}
          {areTimeFieldsDisabled && !isJoining && subThematicTypeFields}

          {canWriteClinical && (
            <form.Field name="note">
              {(field) => (
                <FormField>
                  <Label htmlFor="appointment-note">
                    Notes de transmission
                    {notesRequired && <span className="text-red-600"> *</span>}
                  </Label>
                  <TextArea
                    id="appointment-note"
                    value={field.state.value}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                      field.handleChange(e.target.value)
                    }
                    onBlur={field.handleBlur}
                  />
                </FormField>
              )}
            </form.Field>
          )}
        </PopupBody>
      )}

      {step === 1 ? (
        <PopupFooter className="items-center justify-between mt-auto">
          <span className="text-[13px] text-text-light">
            Complets, déjà réservés ou heures prises : affichés, grisés.
          </span>
          <Button variant="outline" onClick={onClose}>
            <X className="w-4 h-4" />
            Annuler
          </Button>
        </PopupFooter>
      ) : (
        <PopupFooter className="mt-auto">
          <Button variant="outline" onClick={handleBack}>
            <ArrowLeft className="w-4 h-4" />
            Retour
          </Button>
          <Button
            variant="default"
            onClick={() => form.handleSubmit()}
            disabled={isBlocked}
            isLoading={
              createAppointment.isPending || updateAppointment.isPending
            }
          >
            <Check className="w-4 h-4" />
            {isJoining ? 'Ajouter au rendez-vous' : 'Créer le rendez-vous'}
          </Button>
        </PopupFooter>
      )}
    </>
  )
}

export default AddPatientToSlotForm
