import { ChevronDown, ChevronRight, ListTodo } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useCurrentScale } from '@/navigation/navigation.ts'
import {
  type InboxConvocation,
  type InboxService,
  type InboxTask,
  useConvocations,
  useInboxMutations,
} from '@/queries/useInbox.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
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

export function TasksPanel({
  services,
  tasks,
  focus,
  onFocusDone,
  onSubPopupOpenChange,
}: {
  services: InboxService[]
  tasks: InboxTask[]
  focus: Focus
  onFocusDone: () => void
  onSubPopupOpenChange?: (open: boolean) => void
}) {
  const me = useAuthStore((state) => state.user?.id)
  const courant = useCurrentScale()
  const { setTaskDone, setConvocationSent } = useInboxMutations()
  const [storedServiceId, setServiceId, showServiceId] =
    useStoredFilter<string>('inbox.tasks.filters', 'serviceId', 'all')
  const [storedScope, setScope, showScope] = useStoredFilter<
    'mine' | 'all' | 'convocations'
  >('inbox.tasks.filters', 'scope', 'mine')
  const withConvocations = services.some((s) => s.canConvocations)
  const scope =
    storedScope === 'convocations' && !withConvocations ? 'mine' : storedScope
  const convocationsMode = scope === 'convocations'
  const convocations = useConvocations(services, convocationsMode)
  const serviceId = services.some((s) => s.serviceId === storedServiceId)
    ? storedServiceId
    : 'all'
  const [showDone, setShowDone] = useState(false)
  const [highlight, setHighlight] = useState<string | null>(null)
  const [pending, setPending] = useState<Record<string, boolean>>({})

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
  const visibleConvocations = convocations.filter(
    (c) => serviceId === 'all' || c.service.serviceId === serviceId,
  )
  const counts = Object.fromEntries(
    services.map((s) => [
      s.serviceId,
      convocationsMode
        ? convocations.filter(
            (c) => c.service.serviceId === s.serviceId && !pending[c.id],
          ).length
        : tasks.filter((t) => t.service.serviceId === s.serviceId && !isDone(t))
            .length,
    ]),
  )
  // Cochée : la ligne reste barrée jusqu'au rechargement, qui la retire de la liste.
  const sendConvocation = (c: InboxConvocation) => {
    setPending((p) => ({ ...p, [c.id]: true }))
    setConvocationSent.mutate(c, {
      onError: () => setPending(({ [c.id]: _, ...rest }) => rest),
    })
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
  const row = (t: InboxTask) => (
    <TaskRow
      key={t.id}
      task={t}
      done={isDone(t)}
      highlighted={highlight === t.id}
      showService={serviceId === 'all'}
      onToggle={t.service.canWriteTasks ? () => toggle(t) : undefined}
    />
  )

  return (
    <>
      <PanelHeader icon={ListTodo} title="Tâches" count={myOpen} />
      <FilterBar>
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
            ...(withConvocations
              ? [['convocations', 'Convocations'] as ['convocations', string]]
              : []),
          ]}
          value={scope}
          onChange={setScope}
        />
      </FilterBar>
      {convocationsMode ? (
        <div className="flex-1 overflow-y-auto">
          {visibleConvocations.length === 0 ? (
            <p className="px-[18px] py-8 text-center text-sm text-text-light">
              Aucune convocation à envoyer
            </p>
          ) : (
            visibleConvocations.map((c) => (
              <ConvocationRow
                key={c.id}
                convocation={c}
                showService={serviceId === 'all'}
                done={pending[c.id] === true}
                onToggle={
                  c.service.canWriteConvocations
                    ? () => sendConvocation(c)
                    : undefined
                }
              />
            ))
          )}
        </div>
      ) : (
        taskList()
      )}
      <div className="px-[18px] py-2.5 border-t border-border text-[13px] text-text-light">
        {convocationsMode
          ? 'Cochez une fois la convocation envoyée.'
          : 'Les soignants mentionnés reçoivent une notification.'}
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
            <p className="px-[18px] py-8 text-center text-sm text-text-light">
              Aucune tâche en cours
            </p>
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
