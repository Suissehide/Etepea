import { cn } from '@etepea/ui/cn'
import { DatePicker } from '@etepea/ui/datePicker'
import { FormField } from '@etepea/ui/formField'
import { TextArea } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import { Select } from '@etepea/ui/select'
import { Switch } from '@etepea/ui/switch'
import { TimePicker } from '@etepea/ui/timePicker'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'
import {
  CalendarCheck,
  CalendarX,
  ChevronDown,
  ChevronUp,
  GripHorizontal,
  Loader2,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import type React from 'react'
import { useCallback, useId, useMemo, useState } from 'react'

import { PatientApi } from '../../api/patient.api.ts'
import { APPOINTMENT_TYPE_OPTIONS } from '../../constants/appointment.constant.ts'
import { PATIENT } from '../../constants/process.constant.ts'
import { SLOT_DURATIONS } from '../../constants/slot.constant.ts'
import { useCan } from '../../hooks/useCan.ts'
import { thematicLabel } from '../../libs/utils.ts'
import { usePathwayTemplateQueries } from '../../queries/usePathwayTemplate.ts'
import { useSubThematicQueries } from '../../queries/useSubThematic.ts'
import { useThematicQueries } from '../../queries/useThematic.ts'
import type {
  EnrollmentPreview,
  PathwayEnrollment,
  TimeOfDay,
} from '../../types/patient.ts'

const DURATION_OPTIONS = SLOT_DURATIONS.map((d) => ({
  value: String(d),
  label: `${d} minutes`,
}))

export type PathwayPeriod = 'morning' | 'afternoon' | 'fullday'

const PERIOD_TO_TIME_OF_DAY: Record<PathwayPeriod, TimeOfDay> = {
  morning: 'MORNING',
  afternoon: 'AFTERNOON',
  fullday: 'ALL_DAY',
}

// Heure « au plus tôt » proposée tant qu'aucune n'est choisie.
const DEFAULT_START_HOUR = 6

const PERIOD_OPTIONS: { value: PathwayPeriod; label: string }[] = [
  { value: 'morning', label: 'Matin' },
  { value: 'afternoon', label: 'Après-midi' },
  { value: 'fullday', label: 'Journée' },
]

export interface AddedPathway {
  id: string
  tag: string
  color: string
  period: PathwayPeriod
  thematicID: string
  subThematicID: string
  thematicDuration: number | null
  type: string
  transmissionNotes: string
  transmissionNotesRequired: boolean
  optional: boolean
  // null : date automatique, calculée par l'aperçu.
  startDate: string | null
}

export function usePathwaySelector(patientID?: string) {
  const canWriteClinical = useCan('clinical:write')
  const { pathwayTemplates } = usePathwayTemplateQueries()
  const { thematics } = useThematicQueries()
  const [addedPathways, setAddedPathways] = useState<AddedPathway[]>([])
  const [expandedPathwayId, setExpandedPathwayId] = useState<string | null>(
    null,
  )
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [withinPrincipal, setWithinPrincipal] = useState(true)
  const [allowGaps, setAllowGaps] = useState(false)

  const templateOf = useCallback(
    (tag: string) => (pathwayTemplates ?? []).find((t) => t.mainTag === tag),
    [pathwayTemplates],
  )

  const allTags = useMemo(
    () => [...new Set((pathwayTemplates ?? []).map((t) => t.mainTag))].sort(),
    [pathwayTemplates],
  )

  // Un même parcours peut être ajouté plusieurs fois : chaque exemplaire part après le précédent.
  const tagOptions = allTags.map((tag) => {
    const template = templateOf(tag)
    return {
      value: tag,
      label: tag,
      color: template?.color,
      hint: template?.firstAppointmentOnly ? 'Individuel' : 'Collectif',
      optional: template?.optional ?? false,
    }
  })

  const handleAddTags = (tags: string[]) => {
    const newPathways = tags.map((tag) => {
      const template = templateOf(tag)
      return {
        id: `${tag}-${Date.now()}-${Math.random()}`,
        tag,
        color: template?.color ?? '#2563eb',
        period: 'fullday' as PathwayPeriod,
        thematicID: '',
        subThematicID: '',
        thematicDuration: null,
        type: '',
        transmissionNotes: '',
        transmissionNotesRequired: template?.transmissionNotesRequired ?? false,
        optional: template?.optional ?? false,
        startDate: null,
      }
    })
    // Notes obligatoires : leur panneau s'ouvre, sinon le champ resterait caché.
    const required = newPathways.find((p) => p.transmissionNotesRequired)
    if (required && canWriteClinical) {
      setExpandedPathwayId(required.id)
    }
    // Les principaux restent en tête, les optionnels partent de leur début.
    setAddedPathways((prev) =>
      [...prev, ...newPathways].sort(
        (a, b) => Number(a.optional) - Number(b.optional),
      ),
    )
  }

  const enrollments: PathwayEnrollment[] = addedPathways.map((p) => ({
    tag: p.tag,
    timeOfDay: PERIOD_TO_TIME_OF_DAY[p.period],
    thematicID: p.thematicID || undefined,
    subThematicID: p.subThematicID || undefined,
    type: p.type || undefined,
    transmissionNotes: p.transmissionNotes || undefined,
    duration: p.thematicDuration ?? undefined,
    startDate: p.startDate ?? undefined,
  }))

  // Sans notes ni type, qui n'influent pas sur le parcours retenu : les saisir ne relance pas l'aperçu.
  const previewInput = enrollments.map(
    ({ transmissionNotes, type, ...rest }) => rest,
  )
  const { data } = useQuery({
    queryKey: [
      PATIENT.ENROLL_PREVIEW,
      patientID,
      previewInput,
      withinPrincipal,
      allowGaps,
    ],
    queryFn: () =>
      PatientApi.previewEnrollments(
        previewInput,
        patientID,
        withinPrincipal,
        allowGaps,
      ),
    enabled: previewInput.length > 0,
    placeholderData: keepPreviousData,
  })
  // Tant que l'aperçu ne correspond pas à la liste (ajout, retrait), on ne l'affiche pas.
  const previews = data?.length === addedPathways.length ? data : undefined

  const plannable = addedPathways.flatMap((p, i) =>
    previews?.[i]?.startDate
      ? [{ pathway: p, enrollment: enrollments[i] }]
      : [],
  )

  const toggleExpand = (pathwayId: string) => {
    setExpandedPathwayId((prev) => (prev === pathwayId ? null : pathwayId))
  }

  const updatePathway = (id: string, updates: Partial<AddedPathway>) => {
    setAddedPathways((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    )
  }

  const handleRemovePathway = (id: string) => {
    setAddedPathways((prev) => prev.filter((p) => p.id !== id))
  }

  const movePathway = (index: number, delta: number) => {
    setAddedPathways((prev) => {
      const target = index + delta
      if (
        target < 0 ||
        target >= prev.length ||
        prev[target].optional !== prev[index].optional
      ) {
        return prev
      }
      const next = [...prev]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    })
  }

  const handleDragStart = (index: number) => setDraggedIndex(index)

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (
      draggedIndex === null ||
      draggedIndex === index ||
      addedPathways[draggedIndex].optional !== addedPathways[index].optional
    ) {
      return
    }
    movePathway(draggedIndex, index - draggedIndex)
    setDraggedIndex(index)
  }

  const handleDragEnd = () => setDraggedIndex(null)

  const reset = useCallback(() => {
    setAddedPathways([])
    setExpandedPathwayId(null)
    setDraggedIndex(null)
    setWithinPrincipal(true)
  }, [])

  return {
    enrollments,
    previews,
    plannableEnrollments: plannable.map((p) => p.enrollment),
    // Sans droit d'écriture clinique, le champ n'est pas affiché : rien à exiger.
    missingTransmissionNotes:
      canWriteClinical &&
      plannable.some(
        ({ pathway }) =>
          pathway.transmissionNotesRequired &&
          !pathway.transmissionNotes.trim(),
      ),
    tagOptions,
    thematics,
    addedPathways,
    expandedPathwayId,
    draggedIndex,
    withinPrincipal,
    setWithinPrincipal,
    allowGaps,
    setAllowGaps,
    handleAddTags,
    toggleExpand,
    updatePathway,
    handleRemovePathway,
    movePathway,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    reset,
  }
}

const SMALL_CAPS =
  'text-[11px] font-semibold uppercase tracking-wide text-text-light'

function PreviewBadge({ preview }: { preview?: EnrollmentPreview }) {
  if (!preview) {
    return (
      <span className="h-[34px] flex items-center gap-2 px-2.5 text-sm text-text-light">
        <Loader2 className="w-4 h-4 animate-spin" />
        Calcul…
      </span>
    )
  }
  if (!preview.startDate) {
    return (
      <span className="h-[34px] flex items-center gap-2 px-2.5 rounded-md bg-red-50 text-red-700 text-sm font-semibold">
        <CalendarX className="w-4 h-4" />
        Aucune date
      </span>
    )
  }
  return (
    <span className="h-[34px] flex items-center gap-2 px-2.5 rounded-md bg-green-50 text-green-700 text-sm font-semibold">
      <CalendarCheck className="w-4 h-4" />
      Départ le {dayjs.utc(preview.startDate).format('DD/MM/YYYY')}
    </span>
  )
}

function RemainingPlaces({ preview }: { preview?: EnrollmentPreview }) {
  const places = preview?.startDate ? preview.remainingPlaces : null
  if (places == null) {
    return null
  }
  const plural = places > 1 ? 's' : ''
  return (
    <span className="text-[11px] text-text-light whitespace-nowrap">
      {places} place{plural} restante{plural}
    </span>
  )
}

interface PathwayItemProps {
  pathway: AddedPathway
  index: number
  count: number
  preview?: EnrollmentPreview
  isExpanded: boolean
  isDragged: boolean
  thematicOptions: { value: string; label: string }[]
  thematics: ReturnType<typeof useThematicQueries>['thematics']
  subThematics: ReturnType<typeof useSubThematicQueries>['subThematics']
  onToggleExpand: () => void
  onRemove: () => void
  onMove: (delta: number) => void
  onUpdate: (updates: Partial<AddedPathway>) => void
  onDragStart: () => void
  onDragOver: (e: React.DragEvent) => void
  onDragEnd: () => void
}

function PathwayItem({
  pathway,
  index,
  count,
  preview,
  isExpanded,
  isDragged,
  thematicOptions,
  thematics,
  subThematics,
  onToggleExpand,
  onRemove,
  onMove,
  onUpdate,
  onDragStart,
  onDragOver,
  onDragEnd,
}: PathwayItemProps) {
  const [datePickerOpen, setDatePickerOpen] = useState(false)
  const startDate = pathway.startDate
    ? dayjs.utc(pathway.startDate)
    : dayjs
        .utc(preview?.from ?? dayjs.utc())
        .startOf('day')
        .hour(DEFAULT_START_HOUR)
  const blocked = !!preview && !preview.startDate
  // Le back n'écrit la note que pour qui a ce droit.
  const canWriteClinical = useCan('clinical:write')
  const attachedTo = (thematicID: string) =>
    (subThematics ?? []).filter(
      (s) => !thematicID || s.thematics.some((t) => t.id === thematicID),
    )
  // Parcours individuel : sans choix, la thématique est celle du premier créneau disponible.
  const slotThematic = thematics?.find((t) => t.id === preview?.thematicID)
  const subThematicOptions = attachedTo(
    pathway.thematicID || slotThematic?.id || '',
  )
    .map((s) => ({ value: s.id, label: `${s.name} (${s.duration} min)` }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'))

  return (
    <li
      onDragOver={onDragOver}
      className={cn(
        'rounded-lg border bg-white overflow-hidden transition-opacity',
        blocked ? 'border-red-200' : 'border-border',
        isDragged && 'opacity-50',
      )}
    >
      <div className="grid grid-cols-[28px_22px_minmax(0,1fr)_272px_190px_84px] items-end gap-2.5 p-3 pl-2">
        <span className="self-center flex flex-col items-center text-text-light">
          <button
            type="button"
            aria-label="Monter"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            className="h-4 cursor-pointer disabled:opacity-30 disabled:cursor-default"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Glisser pour réordonner"
            draggable
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            className="cursor-move text-slate-300"
          >
            <GripHorizontal className="w-3.5 h-3" />
          </button>
          <button
            type="button"
            aria-label="Descendre"
            disabled={index === count - 1}
            onClick={() => onMove(1)}
            className="h-4 cursor-pointer disabled:opacity-30 disabled:cursor-default"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </span>

        <span className="self-center w-[22px] h-[22px] rounded-full bg-foreground text-white text-xs font-bold flex items-center justify-center">
          {index + 1}
        </span>

        <div className="flex flex-col gap-1.5 min-w-0">
          <span className="flex items-center gap-2 text-[15px] font-semibold text-foreground min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-[3px] shrink-0"
              style={{ backgroundColor: pathway.color }}
            />
            <span className="truncate">{pathway.tag}</span>
          </span>
          <div className="flex gap-0.5 p-0.5 bg-muted rounded-md self-start">
            {PERIOD_OPTIONS.map((option) => {
              const active = pathway.period === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdate({ period: option.value })}
                  className={cn(
                    'h-6 px-2 rounded text-xs whitespace-nowrap cursor-pointer',
                    active
                      ? 'bg-white text-foreground font-semibold shadow-sm'
                      : 'text-text-light',
                  )}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className={SMALL_CAPS}>Au plus tôt le</span>
          <div className="flex gap-1.5">
            <DatePicker
              aria-label="Au plus tôt le"
              className="h-[34px]"
              open={datePickerOpen}
              onOpen={() => setDatePickerOpen(true)}
              onClose={() => setDatePickerOpen(false)}
              value={startDate}
              onChange={(date) => {
                if (date?.isValid()) {
                  onUpdate({
                    startDate: date
                      .hour(startDate.hour())
                      .minute(startDate.minute())
                      .toISOString(),
                  })
                }
              }}
            />
            <div className="w-[104px] shrink-0">
              <TimePicker
                aria-label="À partir de"
                className="h-[34px]"
                value={startDate}
                onChange={(time) => {
                  if (time?.isValid()) {
                    onUpdate({
                      startDate: startDate
                        .hour(time.hour())
                        .minute(time.minute())
                        .toISOString(),
                    })
                  }
                }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={SMALL_CAPS}>Résultat</span>
            <RemainingPlaces preview={preview} />
          </span>
          <PreviewBadge preview={preview} />
        </div>

        <div className="flex gap-1 justify-end">
          <button
            type="button"
            aria-label="Options"
            aria-expanded={isExpanded}
            onClick={onToggleExpand}
            className={cn(
              'w-9 h-[34px] flex items-center justify-center rounded-md border cursor-pointer',
              isExpanded
                ? 'border-primary bg-blue-50 text-primary'
                : 'border-border bg-white text-text-dark',
            )}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Retirer"
            onClick={onRemove}
            className="w-9 h-[34px] flex items-center justify-center rounded-md border border-border bg-white text-red-600 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {blocked && (
        <div className="flex items-center justify-between gap-3 mx-3 mb-3 ml-[68px] px-3 py-2.5 rounded-md bg-red-50 text-[13px] text-red-900">
          <span>{preview.reason}</span>
          <button
            type="button"
            onClick={() => setDatePickerOpen(true)}
            className="shrink-0 h-7 px-2.5 rounded-md border border-red-200 bg-white text-red-700 text-[13px] font-semibold cursor-pointer"
          >
            Choisir une autre date
          </button>
        </div>
      )}

      {isExpanded && (
        <div className="flex flex-col gap-2.5 py-3.5 pr-3 pl-[68px] border-t border-border bg-slate-50">
          <span className="text-xs text-text-light">
            Options des rendez-vous créés
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            <FormField>
              <Label htmlFor={`thematic-${pathway.id}`}>Thématique</Label>
              <Select
                id={`thematic-${pathway.id}`}
                searchable
                placeholder={
                  slotThematic
                    ? thematicLabel(slotThematic)
                    : 'Celle du créneau'
                }
                value={pathway.thematicID}
                options={thematicOptions}
                onValueChange={(value) => {
                  const selected = thematics?.find((t) => t.id === value)
                  const keepSub = attachedTo(value).some(
                    (s) => s.id === pathway.subThematicID,
                  )
                  onUpdate({
                    thematicID: value,
                    ...(!keepSub && { subThematicID: '' }),
                    thematicDuration: selected?.duration ?? null,
                  })
                }}
              />
            </FormField>

            <FormField>
              <Label htmlFor={`sub-thematic-${pathway.id}`}>
                Sous-thématique
              </Label>
              <Select
                id={`sub-thematic-${pathway.id}`}
                searchable
                placeholder="Aucune"
                disabled={subThematicOptions.length === 0}
                value={pathway.subThematicID}
                options={subThematicOptions}
                onValueChange={(value) => {
                  const selected = subThematics?.find((s) => s.id === value)
                  const thematic =
                    thematics?.find((t) => t.id === pathway.thematicID) ??
                    slotThematic
                  onUpdate({
                    subThematicID: value,
                    thematicDuration:
                      selected?.duration ?? thematic?.duration ?? null,
                  })
                }}
              />
            </FormField>

            <FormField>
              <Label htmlFor={`duration-${pathway.id}`}>Durée</Label>
              <Select
                id={`duration-${pathway.id}`}
                placeholder="Par défaut"
                value={String(pathway.thematicDuration ?? '')}
                options={
                  pathway.thematicDuration &&
                  !DURATION_OPTIONS.some(
                    (o) => o.value === String(pathway.thematicDuration),
                  )
                    ? [
                        ...DURATION_OPTIONS,
                        {
                          value: String(pathway.thematicDuration),
                          label: `${pathway.thematicDuration} minutes`,
                        },
                      ].sort((a, b) => Number(a.value) - Number(b.value))
                    : DURATION_OPTIONS
                }
                onValueChange={(value) =>
                  onUpdate({ thematicDuration: Number(value) })
                }
              />
            </FormField>

            <FormField>
              <Label htmlFor={`type-${pathway.id}`}>Type</Label>
              <Select
                id={`type-${pathway.id}`}
                placeholder="Non renseigné"
                value={pathway.type}
                options={APPOINTMENT_TYPE_OPTIONS}
                onValueChange={(value) => onUpdate({ type: value })}
              />
            </FormField>
          </div>
          {canWriteClinical && (
            <FormField>
              <Label htmlFor={`transmission-${pathway.id}`}>
                Notes de transmission
                {pathway.transmissionNotesRequired && (
                  <span className="text-red-600"> *</span>
                )}
              </Label>
              <TextArea
                id={`transmission-${pathway.id}`}
                rows={3}
                value={pathway.transmissionNotes}
                onChange={(e) =>
                  onUpdate({ transmissionNotes: e.target.value })
                }
              />
            </FormField>
          )}
        </div>
      )}
    </li>
  )
}

interface PathwaySelectorProps {
  state: ReturnType<typeof usePathwaySelector>
}

export function PathwaySelector({ state }: PathwaySelectorProps) {
  const {
    tagOptions,
    thematics,
    addedPathways,
    previews,
    expandedPathwayId,
    draggedIndex,
    withinPrincipal,
    setWithinPrincipal,
    allowGaps,
    setAllowGaps,
    handleAddTags,
    toggleExpand,
    updatePathway,
    handleRemovePathway,
    movePathway,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
  } = state
  const { subThematics } = useSubThematicQueries()
  const withinPrincipalId = useId()
  const allowGapsId = useId()

  const hasOptional =
    tagOptions.some((o) => o.optional) || addedPathways.some((p) => p.optional)

  const thematicOptions = (thematics ?? [])
    .filter((t) => !t.internal)
    .map((t) => ({
      value: t.id,
      label: thematicLabel(t),
    }))

  const renderGroup = (optional: boolean) => {
    const options = tagOptions.filter((o) => o.optional === optional)
    const group = addedPathways.flatMap((pathway, index) =>
      pathway.optional === optional ? [{ pathway, index }] : [],
    )
    return (
      <section className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-foreground">
          {optional ? 'Parcours optionnels' : 'Parcours principaux'}
          <span className="font-normal text-text-light">
            {optional
              ? ' · partent au début du parcours principal'
              : ', par priorité'}
          </span>
        </span>
        {optional && (
          <label
            htmlFor={withinPrincipalId}
            className="flex items-center gap-2 text-sm text-foreground cursor-pointer"
          >
            <Switch
              id={withinPrincipalId}
              checked={withinPrincipal}
              onCheckedChange={setWithinPrincipal}
            />
            Rendez-vous compris dans la durée du parcours principal
          </label>
        )}
        {optional && (
          <label
            htmlFor={allowGapsId}
            className="flex items-center gap-2 text-sm text-foreground cursor-pointer"
          >
            <Switch
              id={allowGapsId}
              checked={allowGaps}
              onCheckedChange={setAllowGaps}
            />
            Prendre le créneau le plus tôt, même avec un trou dans la journée
          </label>
        )}
        <Select
          searchable
          clearable={false}
          className="h-[42px]"
          icon={<Plus className="w-4 h-4 text-primary shrink-0" />}
          placeholder={
            optional
              ? 'Ajouter un parcours optionnel…'
              : 'Ajouter un parcours principal…'
          }
          emptyMessage="Aucun parcours"
          value=""
          options={options}
          onValueChange={(tag) => tag && handleAddTags([tag])}
        />
        {group.length === 0 ? (
          <div className="p-6 border border-dashed border-slate-300 rounded-lg text-center text-sm text-text-light">
            Aucun parcours ajouté
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {group.map(({ pathway, index }, position) => (
              <PathwayItem
                key={pathway.id}
                pathway={pathway}
                index={position}
                count={group.length}
                preview={previews?.[index]}
                isExpanded={expandedPathwayId === pathway.id}
                isDragged={draggedIndex === index}
                thematicOptions={thematicOptions}
                thematics={thematics}
                subThematics={subThematics}
                onToggleExpand={() => toggleExpand(pathway.id)}
                onRemove={() => handleRemovePathway(pathway.id)}
                onMove={(delta) => movePathway(index, delta)}
                onUpdate={(updates) => updatePathway(pathway.id, updates)}
                onDragStart={() => handleDragStart(index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDragEnd={handleDragEnd}
              />
            ))}
          </ul>
        )}
      </section>
    )
  }

  return (
    <div className="w-full flex flex-col gap-5">
      {renderGroup(false)}
      {hasOptional && renderGroup(true)}
    </div>
  )
}
