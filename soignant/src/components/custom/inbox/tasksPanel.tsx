import { EtatVide } from '@etepea/ui/etatVide'
import { ChevronDown, ChevronRight, ListTodo } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useCurrentScale } from '@/navigation/navigation.ts'
import {
  byAppointmentDate,
  type InboxConvocation,
  type InboxService,
  type InboxTask,
  useAbsences,
  useConvocations,
  useInboxMutations,
} from '@/queries/useInbox.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import { AbsencesList } from './absenceRow.tsx'
import { ConvocationRow } from './convocationRow.tsx'
import type { Focus } from './inbox.tsx'
import {
  FilterBar,
  PanelHeader,
  Segmented,
  ServiceChips,
  useStoredFilter,
} from './panelChrome.tsx'
import { TaskComposer } from './taskComposer.tsx'
import { TaskRow } from './taskRow.tsx'

const PAGE = 50

type Portee = 'mine' | 'all' | 'convocations' | 'absences'

const PIEDS: Record<Portee, string> = {
  mine: 'Les soignants mentionnés reçoivent une notification.',
  all: 'Les soignants mentionnés reçoivent une notification.',
  convocations: "Cliquez sur l'enveloppe une fois la convocation envoyée.",
  absences: 'Cochez quand la place est réattribuée ou le patient rappelé.',
}

// Sans droit sur les patients, les onglets Convocations et Absences n'existent pas.
const porteeValide = (portee: Portee, avecPatients: boolean): Portee =>
  avecPatients || portee === 'mine' || portee === 'all' ? portee : 'mine'

const ongletsDuPatient = (
  avecPatients: boolean,
  absences: number,
): [Portee, string][] =>
  avecPatients
    ? [
        ['convocations', 'Convocations'],
        ['absences', absences > 0 ? `Absences · ${absences}` : 'Absences'],
      ]
    : []

// Le compteur d'un service dans les puces : ce qui reste à faire dans l'onglet affiché.
const countFor = (
  scope: Portee,
  lignes: { convocations: unknown[]; absences: unknown[]; tasks: unknown[] },
) => {
  if (scope === 'convocations') {
    return lignes.convocations.length
  }
  if (scope === 'absences') {
    return lignes.absences.length
  }
  return lignes.tasks.length
}

export function TasksPanel({
  services,
  tasks,
  focus,
  onFocusDone,
  onSubPopupOpenChange,
  onClose,
}: {
  services: InboxService[]
  tasks: InboxTask[]
  focus: Focus
  onFocusDone: () => void
  onSubPopupOpenChange?: (open: boolean) => void
  onClose: () => void
}) {
  const me = useAuthStore((state) => state.user?.id)
  const courant = useCurrentScale()
  const { setTaskDone, setConvocationSent, deleteTask } = useInboxMutations()
  const [storedServiceId, setServiceId, showServiceId] =
    useStoredFilter<string>('inbox.tasks.filters', 'serviceId', 'all')
  const [storedScope, setScope, showScope] = useStoredFilter<Portee>(
    'inbox.tasks.filters',
    'scope',
    'mine',
  )
  const withConvocations = services.some((s) => s.canConvocations)
  const scope = porteeValide(storedScope, withConvocations)
  const convocationsMode = scope === 'convocations'
  const absencesMode = scope === 'absences'
  const convocations = useConvocations(services, convocationsMode)
  const absences = useAbsences(withConvocations ? services : [])
  const absencesATraiter = absences.filter((a) => a.absenceHandledAt === null)
  const serviceId = services.some((s) => s.serviceId === storedServiceId)
    ? storedServiceId
    : 'all'
  const [showDone, setShowDone] = useState(false)
  const [highlight, setHighlight] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [pending, setPending] = useState<Record<string, boolean>>({})
  // Lignes touchées depuis l'ouverture : une convocation cochée reste affichée jusqu'à la fermeture.
  const [kept, setKept] = useState<Record<string, InboxConvocation>>({})
  const [sent, setSent] = useState<Record<string, boolean>>({})
  const [shown, setShown] = useState(PAGE)
  const moreRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!focus) {
      return
    }
    showServiceId(focus.serviceId)
    showScope('all')
    setShowDone(tasks.some((t) => t.id === focus.taskId && t.doneAt !== null))
    setHighlight(focus.taskId)
    onFocusDone()
  }, [focus, onFocusDone, tasks, showServiceId, showScope])

  // Les convocations arrivent par paquets de PAGE quand le bas de la liste devient visible.
  useEffect(() => {
    const more = moreRef.current
    if (!more) {
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setShown((n) => n + PAGE)
      }
    })
    observer.observe(more)
    return () => observer.disconnect()
  })

  useEffect(() => {
    if (!highlight) {
      return
    }
    document
      .querySelector(`[data-task="${highlight}"]`)
      ?.scrollIntoView({ block: 'nearest' })
    const timer = setTimeout(() => setHighlight(null), 2500)
    return () => clearTimeout(timer)
  }, [highlight])

  const isDone = (t: InboxTask) => pending[t.id] ?? t.doneAt !== null
  const myMetier = (t: InboxTask) =>
    t.soignantIds.some((id) => t.service.soignantIds.includes(id))
  const mine = (t: InboxTask) =>
    me ? t.assigneeIds.includes(me) || t.authorId === me || myMetier(t) : false
  const visible = tasks.filter(
    (t) =>
      (serviceId === 'all' || t.service.serviceId === serviceId) &&
      (scope === 'all' || mine(t)),
  )
  const open = visible.filter((t) => !isDone(t))
  const done = visible.filter(isDone)
  const visibleConvocations = [
    ...convocations.filter((c) => !kept[c.id]),
    ...Object.values(kept),
  ]
    .filter((c) => serviceId === 'all' || c.service.serviceId === serviceId)
    .sort(byAppointmentDate)
  const duService = (s: InboxService) => (x: { service: InboxService }) =>
    x.service.serviceId === s.serviceId
  const counts = Object.fromEntries(
    services.map((s) => [
      s.serviceId,
      countFor(scope, {
        convocations: convocations.filter(
          (c) => duService(s)(c) && !sent[c.id],
        ),
        absences: absencesATraiter.filter(duService(s)),
        tasks: tasks.filter((t) => duService(s)(t) && !isDone(t)),
      }),
    ]),
  )
  const toggleConvocation = (c: InboxConvocation) => {
    const next = !sent[c.id]
    setKept((k) => ({ ...k, [c.id]: c }))
    setSent((s) => ({ ...s, [c.id]: next }))
    setConvocationSent.mutate(
      { c, sent: next },
      { onError: () => setSent((s) => ({ ...s, [c.id]: !next })) },
    )
  }
  const myOpen = tasks.filter(
    (t) => !isDone(t) && me && (t.assigneeIds.includes(me) || myMetier(t)),
  ).length
  const target =
    services.find((s) => s.serviceId === serviceId) ??
    services.find(
      (s) => courant?.scale === 'service' && s.serviceId === courant.serviceId,
    ) ??
    services[0]
  const toggle = (t: InboxTask) => {
    const next = !isDone(t)
    setPending((p) => ({ ...p, [t.id]: next }))
    setTaskDone.mutate(
      { task: t, done: next },
      { onSettled: () => setPending(({ [t.id]: _, ...rest }) => rest) },
    )
  }
  const row = (t: InboxTask) =>
    editing === t.id ? (
      <TaskComposer
        key={t.id}
        service={t.service}
        task={t}
        onCreated={setHighlight}
        onCancel={() => setEditing(null)}
        onSubPopupOpenChange={onSubPopupOpenChange}
      />
    ) : (
      <TaskRow
        key={t.id}
        task={t}
        done={isDone(t)}
        highlighted={highlight === t.id}
        showService={serviceId === 'all'}
        onToggle={t.service.canWriteTasks ? () => toggle(t) : undefined}
        onEdit={
          t.service.canWriteTasks && !isDone(t)
            ? () => setEditing(t.id)
            : undefined
        }
        onDelete={
          t.service.canWriteTasks && isDone(t)
            ? () => deleteTask.mutate(t)
            : undefined
        }
      />
    )

  return (
    <>
      <PanelHeader icon={ListTodo} title="Tâches" count={myOpen} />
      <FilterBar stacked>
        <ServiceChips
          services={services}
          counts={counts}
          value={serviceId}
          onChange={setServiceId}
        />
        <Segmented
          options={[
            ['mine', 'Pour moi'],
            ['all', 'Toutes'],
            ...ongletsDuPatient(withConvocations, absencesATraiter.length),
          ]}
          value={scope}
          onChange={setScope}
          stacked
        />
      </FilterBar>
      {absencesMode ? (
        <AbsencesList
          absences={absences.filter(
            (a) => serviceId === 'all' || a.service.serviceId === serviceId,
          )}
          showService={serviceId === 'all'}
        />
      ) : convocationsMode ? (
        <div className="flex-1 overflow-y-auto">
          {visibleConvocations.length === 0 ? (
            <EtatVide className="px-[18px]">
              Aucune convocation à envoyer
            </EtatVide>
          ) : (
            visibleConvocations
              .slice(0, shown)
              .map((c) => (
                <ConvocationRow
                  key={c.id}
                  convocation={c}
                  showService={serviceId === 'all'}
                  done={sent[c.id] === true}
                  onToggle={
                    c.service.canWriteConvocations
                      ? () => toggleConvocation(c)
                      : undefined
                  }
                  onOpen={onClose}
                />
              ))
          )}
          {shown < visibleConvocations.length && (
            <div ref={moreRef} className="h-8" />
          )}
        </div>
      ) : (
        taskList()
      )}
      <div className="px-[18px] py-2.5 border-t border-border text-[13px] text-text-light">
        {PIEDS[scope]}
      </div>
    </>
  )

  // Appel direct, pas un composant : le brouillon du TaskComposer survit aux rendus.
  function taskList() {
    return (
      <>
        {target?.canWriteTasks && (
          <TaskComposer
            key={target.serviceId}
            service={target}
            onCreated={setHighlight}
            onSubPopupOpenChange={onSubPopupOpenChange}
          />
        )}
        <div className="flex-1 overflow-y-auto">
          {open.length === 0 ? (
            <EtatVide className="px-[18px]">Aucune tâche en cours</EtatVide>
          ) : (
            open.map(row)
          )}
          {done.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowDone(!showDone)}
                className="cursor-pointer w-full flex items-center gap-1 px-[18px] py-2.5 text-[13px] font-semibold text-text-light"
              >
                {showDone ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
                Terminées · {done.length}
              </button>
              {showDone && done.map(row)}
            </>
          )}
        </div>
      </>
    )
  }
}
