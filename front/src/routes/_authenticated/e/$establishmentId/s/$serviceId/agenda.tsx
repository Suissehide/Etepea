import { createFileRoute, useNavigate } from '@tanstack/react-router'
import dayjs, { type Dayjs } from 'dayjs'
import { Printer } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { getDayAppointmentColumns } from '@/columns/dayAppointment.column.tsx'
import VueParSoignant from '@/components/custom/agenda/vueParSoignant.tsx'
import {
  BarreCalendrier,
  type ControleurBarre,
} from '@/components/custom/Calendar/barreCalendrier.tsx'
import CalendarDatePickerButton from '@/components/custom/Calendar/calendarDatePickerButton.tsx'
import OptionsAffichage, {
  useAfficherInternes,
  useAfficherVerrouilles,
} from '@/components/custom/optionsAffichage.tsx'
import PlanningExportModal from '@/components/custom/planning/pdf/planning-export-modal.tsx'
import { useExportExclusions } from '@/components/custom/planning/pdf/useExportExclusions.ts'
import AddAppointmentForm from '@/components/custom/popup/addAppointmentForm.tsx'
import AppointmentForm from '@/components/custom/popup/appointmentForm.tsx'
import { ConfirmDeleteForm } from '@/components/custom/popup/confirmDeleteForm.tsx'
import AppointmentSheet from '@/components/custom/sheet/appointmentSheet.tsx'
import WeekDayStrip from '@/components/custom/weekDayStrip.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { Etiquette } from '@/components/table/etiquette.tsx'
import ReactTable from '@/components/table/reactTable.tsx'
import { Button } from '@/components/ui/button.tsx'
import { useCan } from '@/hooks/useCan.ts'
import { styleSoignant } from '@/libs/color.ts'
import { labelConflicts } from '@/libs/planningConflicts.ts'
import { getFreeIntervals } from '@/libs/slotAvailability.ts'
import {
  buildDaySlotRows,
  type DaySlotRow,
  filterSlotsByLocations,
  filterSlotsByPathwayTemplates,
  groupDaySlotRowsBySoignant,
} from '@/libs/utils.ts'
import { useAppointmentMutations } from '@/queries/useAppointment.ts'
import { usePlanningCycleQueries } from '@/queries/usePlanningCycle.ts'
import {
  useSlotConflictsQuery,
  useSlotsInRangeQuery,
} from '@/queries/useSlot.ts'
import { useSoignantQueries } from '@/queries/useSoignant.ts'
import { useThematicQueries } from '@/queries/useThematic.ts'
import { useAgendaStore, type VueAgenda } from '@/store/useAgendaStore.ts'
import { useDashboardFilterStore } from '@/store/useDashboardFilterStore.ts'
import { useSoignantStore } from '@/store/useSoignantStore.ts'
import type { Slot } from '@/types/slot.ts'
import { dailyTabGuard } from '@/utils/tab-guard.ts'
import { libelleSemaineDu, plageSemaine } from '@/utils/weekCycle.ts'

export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/agenda',
)({
  beforeLoad: dailyTabGuard('agenda:read'),
  // `date` (YYYY-MM-DD) : lien « Voir l'agenda »/« Ouvrir le RDV » du panneau de notifications.
  validateSearch: (
    search: Record<string, unknown>,
  ): { date?: string; rdv?: string } => ({
    date: typeof search.date === 'string' ? search.date : undefined,
    // Rendez-vous visé par un lien : visible malgré les filtres, surligné et amené à l'écran.
    rdv: typeof search.rdv === 'string' ? search.rdv : undefined,
  }),
  component: Agenda,
})

// Popup « Nouveau rendez-vous » du Planning : sur l'intervalle libre choisi, le
// premier intervalle libre d'un créneau individuel, ou le créneau collectif entier.
const getBookingInterval = (row: DaySlotRow, slot: Slot) => {
  if (row.kind === 'free') {
    return { start: row.startDate, end: row.endDate }
  }
  return row.isIndividual
    ? getFreeIntervals(slot)[0]
    : { start: slot.startDate, end: slot.endDate }
}

const getNewAppointmentProps = (row: DaySlotRow | null, slot?: Slot) => {
  if (!row || !slot || (row.appointmentId && !row.isIndividual)) {
    return null
  }
  const interval = getBookingInterval(row, slot)
  if (!interval) {
    return null
  }
  return {
    slotID: slot.id,
    startDate: interval.start,
    endDate: interval.end,
    maxDate: interval.end,
    soignants: row.soignants,
    type: row.isIndividual ? 'individual' : 'multiple',
    strictInterval: true,
  }
}

// Les lignes virtualisées n'existent qu'après leur mesure : on attend que la cible soit posée.
const slotDuRdv = (slots: Slot[] | undefined, rdv: string | undefined) =>
  rdv
    ? slots?.find((slot) => slot.appointments.some((a) => a.id === rdv))
    : undefined

const ligneDuRdv = (rdv: string | undefined) => (row: DaySlotRow) =>
  !!rdv &&
  (row.appointmentId === rdv ||
    row.patients.some((p) => p.appointmentId === rdv))

const useDefilerVersCible = (cibleAffichee: string | null | undefined) => {
  useEffect(() => {
    if (!cibleAffichee) {
      return
    }
    let essais = 30
    let frame = 0
    const viser = () => {
      const ligne = document.querySelector('tr[data-cible]')
      if (ligne) {
        ligne.scrollIntoView({ block: 'center', behavior: 'smooth' })
      } else if (essais-- > 0) {
        frame = requestAnimationFrame(viser)
      }
    }
    frame = requestAnimationFrame(viser)
    return () => cancelAnimationFrame(frame)
  }, [cibleAffichee])
}

const VUES = [
  { type: 'liste', libelle: 'Liste' },
  { type: 'soignant', libelle: 'Par soignant' },
  { type: 'semaine', libelle: 'Semaine' },
]

// « Semaine » mène au Dashboard, la vue semaine du service.
const useChangerDeVue = () => {
  const setVue = useAgendaStore((state) => state.setVue)
  const navigate = useNavigate()
  const params = Route.useParams()
  return (type: string) =>
    type === 'semaine'
      ? navigate({ to: '/e/$establishmentId/s/$serviceId/dashboard', params })
      : setVue(type as VueAgenda)
}

function Agenda() {
  const { date, rdv } = Route.useSearch()
  const jour = useAgendaStore((state) => state.jour)
  const setJour = useAgendaStore((state) => state.setJour)
  const vue = useAgendaStore((state) => state.vue)
  const changerDeVue = useChangerDeVue()
  const selectedDay = useMemo(() => dayjs.utc(jour).startOf('day'), [jour])
  const [openedRow, setOpenedRow] = useState<DaySlotRow | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DaySlotRow | null>(null)
  const [addPatientTargetId, setAddPatientTargetId] = useState<string | null>(
    null,
  )

  const handleDayChange = useCallback(
    (day: Dayjs) => setJour(day.format('YYYY-MM-DD')),
    [setJour],
  )

  // Une notification peut changer `date` sur un agenda deja monte : on suit le nouveau parametre.
  useEffect(() => {
    if (!date) {
      return
    }
    const parsed = dayjs.utc(date)
    if (parsed.isValid()) {
      handleDayChange(parsed.startOf('day'))
    }
  }, [date, handleDayChange])

  const today = dayjs.utc().startOf('day')
  const { planningCycle } = usePlanningCycleQueries()
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)

  // La barre des autres calendriers. Les flèches avancent d'une semaine (même jour de la
  // semaine) : la bande des jours, sous la barre, sert à changer de jour.
  const controleur: ControleurBarre = {
    prev: () => handleDayChange(selectedDay.subtract(1, 'week')),
    next: () => handleDayChange(selectedDay.add(1, 'week')),
    today: () => handleDayChange(today),
    changeView: changerDeVue,
    view: {
      type: vue,
      title: `${libelleSemaineDu(selectedDay, planningCycle)} · ${plageSemaine(selectedDay)}`,
    },
    getButtonState: () => ({
      prev: { text: '', hint: 'Semaine précédente', isDisabled: false },
      next: { text: '', hint: 'Semaine suivante', isDisabled: false },
      today: {
        text: "Aujourd'hui",
        hint: "Aujourd'hui",
        isDisabled: selectedDay.isSame(today, 'day'),
      },
    }),
  }

  // `to` exclusive : le lendemain, sinon la journée serait amputée.
  const dayRange = useMemo(
    () => ({
      from: selectedDay.utc().format('YYYY-MM-DD'),
      to: selectedDay.utc().add(1, 'day').format('YYYY-MM-DD'),
    }),
    [selectedDay],
  )
  const { slots, isPending, dataUpdatedAt } = useSlotsInRangeQuery(dayRange)
  const conflicts = useSlotConflictsQuery(dayRange, dataUpdatedAt)
  const conflictLabels = useMemo(
    () => labelConflicts(conflicts, slots ?? []),
    [conflicts, slots],
  )
  const { createAppointment, deleteAppointment, updateAppointment } =
    useAppointmentMutations()
  const selectedSoignantIDs = useSoignantStore(
    (state) => state.selectedSoignantIDs,
  )
  const soignants = useSoignantStore((state) => state.soignants)
  const { allSoignants } = useSoignantQueries()
  const soignantIDs = useMemo(() => soignants.map((s) => s.id), [soignants])

  const afficherVerrouilles = useAfficherVerrouilles((state) => state.afficher)
  const afficherInternes = useAfficherInternes((state) => state.afficher)
  const { thematics } = useThematicQueries()
  // Même filtre que le Dashboard, mais sans sélection l'Agenda montre tout.
  const mode = useDashboardFilterStore((state) => state.mode)
  const selectedPathwayTemplateIDs = useDashboardFilterStore(
    (state) => state.selectedPathwayTemplateIDs,
  )
  const selectedLocationIDs = useDashboardFilterStore(
    (state) => state.selectedLocationIDs,
  )
  const slotCible = slotDuRdv(slots, rdv)
  const rows = useMemo(() => {
    const visible = (slots ?? []).filter(
      (slot) =>
        (afficherInternes || !slot.slotTemplate?.internal) &&
        (afficherVerrouilles || !slot.locked),
    )
    const filtered =
      mode === 'pathway' && selectedPathwayTemplateIDs.length > 0
        ? filterSlotsByPathwayTemplates(visible, selectedPathwayTemplateIDs)
        : mode === 'location' && selectedLocationIDs.length > 0
          ? filterSlotsByLocations(visible, selectedLocationIDs)
          : visible
    return buildDaySlotRows(
      slotCible && !filtered.includes(slotCible)
        ? [...filtered, slotCible]
        : filtered,
      selectedDay,
      thematics,
    )
  }, [
    slots,
    slotCible,
    selectedDay,
    afficherVerrouilles,
    afficherInternes,
    thematics,
    mode,
    selectedPathwayTemplateIDs,
    selectedLocationIDs,
  ])

  const estCible = useMemo(() => ligneDuRdv(rdv), [rdv])
  const groups = useMemo(
    () =>
      groupDaySlotRowsBySoignant(
        rows,
        mode === 'soignant' ? selectedSoignantIDs : [],
        allSoignants ?? [],
        estCible,
      ),
    [rows, estCible, mode, selectedSoignantIDs, allSoignants],
  )

  const cibleAffichee = groups.some((g) => g.rows.some(estCible)) ? rdv : null
  useDefilerVersCible(cibleAffichee)

  const addPatientTarget =
    rows
      .flatMap((row) => [row, ...(row.subRows ?? [])])
      .find((row) => row.id === addPatientTargetId) ?? null
  const addPatientSlot = slots?.find(
    (slot) => slot.id === addPatientTarget?.slotId,
  )
  // Collectif : le « + » ouvre directement ses patients, le rendez-vous se crée à la validation.
  const editPatients =
    !!addPatientTarget &&
    !addPatientTarget.isIndividual &&
    (!!addPatientTarget.appointmentId || addPatientTarget.patients.length === 0)
  const canCreateAppointment = useCan('appointment:create')
  const canWriteAppointment = useCan('appointment:write')
  const newAppointment =
    editPatients || !canCreateAppointment
      ? null
      : getNewAppointmentProps(addPatientTarget, addPatientSlot)

  const columns = useMemo(
    () =>
      getDayAppointmentColumns({
        onOpen: (row) => setOpenedRow(row),
        onDelete: canWriteAppointment ? setDeleteTarget : undefined,
        onAddPatient: (row) => setAddPatientTargetId(row.id),
        soignantIDs,
        conflictLabels,
      }),
    [soignantIDs, conflictLabels, canWriteAppointment],
  )

  return (
    <DashboardLayout components={['agenda']}>
      <div className="flex-1 min-h-0 bg-background p-6 rounded-lg flex flex-col w-full gap-4">
        <BarreCalendrier
          controller={controleur}
          onChoisirDate={setAnchorEl}
          className="px-0 pb-0 flex-wrap"
          vues={VUES}
          filtres={
            <>
              <OptionsAffichage options={['internes']} />
              <ExportButton
                initialDate={selectedDay.format('YYYY-MM-DD')}
                selectedSoignantIDs={selectedSoignantIDs}
              />
            </>
          }
        />
        <div className="-mx-6 border-y border-border bg-surface-douce px-6 py-2.5">
          <WeekDayStrip value={selectedDay} onChange={handleDayChange} />
        </div>
        <CalendarDatePickerButton
          anchorEl={anchorEl}
          setAnchorEl={setAnchorEl}
          value={anchorEl ? selectedDay : undefined}
          cycle={planningCycle}
          semainesInterdites={planningCycle?.forbiddenWeekStarts ?? []}
          onChange={(date) => {
            if (date) {
              handleDayChange(dayjs.utc(date.format('YYYY-MM-DD')))
            }
            setAnchorEl(null)
          }}
        />

        <h2 className="text-base font-semibold text-text-dark first-letter:uppercase">
          {selectedDay.format('dddd D MMMM')}
        </h2>

        <Journee
          isPending={isPending}
          vue={vue}
          groups={groups}
          columns={columns}
          soignantIDs={soignantIDs}
          estCible={estCible}
          onOuvrir={setOpenedRow}
          onReserver={(row) => setAddPatientTargetId(row.id)}
        />

        <AppointmentSheet
          open={!!openedRow?.appointmentId}
          setOpen={() => setOpenedRow(null)}
          eventID={openedRow?.appointmentId ?? ''}
          soignants={openedRow?.soignants}
        />

        {editPatients &&
          addPatientTarget &&
          (addPatientTarget.appointmentId
            ? canWriteAppointment
            : canCreateAppointment) && (
            <AppointmentForm
              open
              setOpen={(open) => {
                if (!open) {
                  setAddPatientTargetId(null)
                }
              }}
              row={addPatientTarget}
              isPending={
                updateAppointment.isPending || createAppointment.isPending
              }
              onConfirm={(params) => {
                if (addPatientTarget.appointmentId) {
                  updateAppointment.mutate(params)
                } else if (addPatientSlot) {
                  createAppointment.mutate({
                    startDate: addPatientSlot.startDate,
                    endDate: addPatientSlot.endDate,
                    slotID: addPatientSlot.id,
                    type: params.type,
                    patientIDs: params.appointmentPatients.map(
                      (p) => p.patientID,
                    ),
                  })
                }
                setAddPatientTargetId(null)
              }}
              onRequestDelete={() => {
                if (addPatientTarget.appointmentId) {
                  setDeleteTarget(addPatientTarget)
                }
                setAddPatientTargetId(null)
              }}
            />
          )}

        {newAppointment && (
          <AddAppointmentForm
            open
            setOpen={(open) => {
              if (!open) {
                setAddPatientTargetId(null)
              }
            }}
            {...newAppointment}
            handleCreateAppointment={(params) => {
              createAppointment.mutate(params)
              setAddPatientTargetId(null)
            }}
            isPending={createAppointment.isPending}
          />
        )}

        <ConfirmDeleteForm
          open={!!deleteTarget}
          setOpen={(open) => {
            if (!open) {
              setDeleteTarget(null)
            }
          }}
          onConfirm={() => {
            if (deleteTarget?.appointmentId) {
              deleteAppointment.mutate(deleteTarget.appointmentId)
            }
            setDeleteTarget(null)
          }}
          loading={deleteAppointment.isPending}
          title="Supprimer le rendez-vous"
          description="Voulez-vous vraiment supprimer ce rendez-vous ? Cette action est irréversible."
        />
      </div>
    </DashboardLayout>
  )
}

function ExportButton({
  initialDate,
  selectedSoignantIDs,
}: {
  initialDate: string
  selectedSoignantIDs: string[]
}) {
  const [open, setOpen] = useState(false)
  const exportExclusions = useExportExclusions(selectedSoignantIDs)
  if (!useCan('pdf:export')) {
    return null
  }
  return (
    <>
      <Button
        variant="outline"
        className="rounded-lg px-3.5"
        onClick={() => setOpen(true)}
      >
        <Printer size={16} />
        Exporter
      </Button>
      {open && (
        <PlanningExportModal
          initialDate={initialDate}
          {...exportExclusions}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

// La journée : « Liste » (un tableau par soignant) ou « Par soignant » (en colonnes).
function Journee({
  isPending,
  vue,
  groups,
  columns,
  soignantIDs,
  estCible,
  onOuvrir,
  onReserver,
}: {
  isPending: boolean
  vue: VueAgenda
  groups: ReturnType<typeof groupDaySlotRowsBySoignant>
  columns: ReturnType<typeof getDayAppointmentColumns>
  soignantIDs: string[]
  estCible: (row: DaySlotRow) => boolean
  onOuvrir: (row: DaySlotRow) => void
  onReserver: (row: DaySlotRow) => void
}) {
  if (isPending || groups.length === 0) {
    return (
      <ReactTable<DaySlotRow>
        data={[]}
        columns={columns}
        filterId="day-appointment"
        isLoading={isPending}
        fixedLayout
        emptyState="Aucun créneau ce jour-là"
      />
    )
  }
  if (vue === 'soignant') {
    return (
      <VueParSoignant
        colonnes={groups}
        soignantIDs={soignantIDs}
        estCible={estCible}
        onOuvrir={onOuvrir}
        onReserver={onReserver}
      />
    )
  }
  return (
    <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-6">
      {groups.map(({ soignant, rows: soignantRows }) => (
        <section
          key={soignant?.id ?? 'sans-soignant'}
          className="shrink-0 flex flex-col gap-2"
        >
          <h2>
            {soignant ? (
              <Etiquette style={styleSoignant(soignant.id, soignantIDs)}>
                {soignant.name}
              </Etiquette>
            ) : (
              <Etiquette ton="neutre">Sans soignant</Etiquette>
            )}
          </h2>
          <ReactTable<DaySlotRow>
            data={soignantRows}
            columns={columns}
            getSubRows={(row) => row.subRows}
            filterId="day-appointment"
            onRowClick={(row) => row.appointmentId && onOuvrir(row)}
            isRowHighlighted={estCible}
            autoRowHeight
            fixedLayout
          />
        </section>
      ))}
    </div>
  )
}
