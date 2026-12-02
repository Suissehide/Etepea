import { Link } from '@tanstack/react-router'
import { Bell, CheckCheck } from 'lucide-react'
import { useState } from 'react'

import {
  type InboxNotification,
  type InboxService,
  useInboxMutations,
  useServiceMembers,
} from '@/queries/useInbox.ts'
import { usePlanningRestore } from '@/queries/usePlanningRestore.ts'
import { dayGroup, whenLabel } from './inbox.utils.ts'
import {
  isPlanningDeletion,
  notificationTarget,
  notificationText,
  notificationTypeOf,
} from './notificationTypes.tsx'
import {
  FilterBar,
  PanelHeader,
  Segmented,
  ServiceChips,
} from './panelChrome.tsx'

const FILTERS_KEY = 'inbox.notifications.filters'

function useStoredFilter<T extends string>(field: string, initial: T) {
  const [value, setValue] = useState<T>(
    () =>
      JSON.parse(localStorage.getItem(FILTERS_KEY) ?? '{}')[field] ?? initial,
  )
  const set = (v: T) => {
    setValue(v)
    const all = JSON.parse(localStorage.getItem(FILTERS_KEY) ?? '{}')
    localStorage.setItem(FILTERS_KEY, JSON.stringify({ ...all, [field]: v }))
  }
  return [value, set] as const
}

const GROUPS = ["Aujourd'hui", 'Hier', 'Cette semaine', 'Plus ancien'] as const

function NotificationRow({
  n,
  onOpen,
  onRestore,
}: {
  n: InboxNotification
  onOpen: (n: InboxNotification) => void
  onRestore: (n: InboxNotification) => void
}) {
  const members = useServiceMembers(n.service)
  const unread = n.readAt === null
  const { icon: Icon, color, tint, kind, cta } = notificationTypeOf(n.type)
  const target = notificationTarget(n)
  const showCta = cta !== '' && (target.kind !== 'task' || n.service.canTasks)
  const restorable = isPlanningDeletion(n)
  return (
    <div className={unread ? 'bg-[#f8fbff]' : 'bg-white'}>
      <button
        type="button"
        onClick={() => onOpen(n)}
        className="cursor-pointer w-full text-left flex gap-3 px-[18px] py-3 hover:bg-[#f8fafc]"
      >
        <span
          style={{ backgroundColor: tint, color }}
          className="w-[34px] h-[34px] shrink-0 rounded-full flex items-center justify-center"
        >
          <Icon className="w-4 h-4" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm text-foreground">
            {notificationText(n, members)}
          </span>
          <span className="block text-xs text-text-light mt-0.5">
            {kind} · {whenLabel(n.createdAt)}
          </span>
          {showCta && !restorable && (
            <span className="block text-[13px] text-primary font-medium mt-1">
              {cta}
            </span>
          )}
        </span>
        {unread && (
          <>
            <span
              aria-hidden="true"
              className="w-2 h-2 mt-1.5 shrink-0 rounded-full bg-primary"
            />
            <span className="sr-only">Non lue</span>
          </>
        )}
      </button>
      {restorable && (
        <button
          type="button"
          onClick={() => onRestore(n)}
          className="cursor-pointer ml-[64px] mb-3 text-[13px] text-primary font-medium"
        >
          Restaurer
        </button>
      )}
    </div>
  )
}

export function NotificationsPanel({
  services,
  notifications,
  onOpenNotification,
  onClose,
}: {
  services: InboxService[]
  notifications: InboxNotification[]
  onOpenNotification: (n: InboxNotification) => void
  onClose: () => void
}) {
  const [storedServiceId, setServiceId] = useStoredFilter<string>(
    'serviceId',
    'all',
  )
  const [scope, setScope] = useStoredFilter<'unread' | 'all'>('scope', 'unread')
  const serviceId = services.some((s) => s.serviceId === storedServiceId)
    ? storedServiceId
    : 'all'
  const { markRead, markAllRead } = useInboxMutations()
  const restore = usePlanningRestore()
  const unread = notifications.filter((n) => n.readAt === null)
  const counts = Object.fromEntries(
    services.map((s) => [
      s.serviceId,
      unread.filter((n) => n.service.serviceId === s.serviceId).length,
    ]),
  )
  const visible = notifications.filter(
    (n) =>
      (serviceId === 'all' || n.service.serviceId === serviceId) &&
      (scope === 'all' || n.readAt === null),
  )
  const byDay = (list: InboxNotification[]) =>
    GROUPS.map((g) => ({
      title: g,
      items: list.filter((n) => dayGroup(n.createdAt) === g),
    })).filter((g) => g.items.length)
  const groups =
    serviceId === 'all'
      ? services
          .map((s) => ({
            service: s,
            days: byDay(
              visible.filter((n) => n.service.serviceId === s.serviceId),
            ),
          }))
          .filter((g) => g.days.length)
      : [{ service: undefined, days: byDay(visible) }]
  const open = (n: InboxNotification) => {
    if (n.readAt === null) {
      markRead.mutate(n)
    }
    onOpenNotification(n)
  }
  const restoreDeletion = (n: InboxNotification) =>
    restore.mutate(
      { service: n.service, activityLogId: String(n.payload.activityLogId) },
      { onSuccess: () => markRead.mutate(n) },
    )

  return (
    <>
      <PanelHeader
        icon={Bell}
        title="Notifications"
        count={unread.length}
        action={
          <button
            type="button"
            disabled={unread.length === 0}
            onClick={() =>
              markAllRead.mutate(services.filter((s) => counts[s.serviceId]))
            }
            className={`cursor-pointer disabled:cursor-default flex items-center gap-1 text-[13px] font-semibold ${unread.length ? 'text-primary' : 'text-[#94a3b8]'}`}
          >
            <CheckCheck className="w-4 h-4" /> Tout lu
          </button>
        }
      />
      <FilterBar>
        <ServiceChips
          services={services}
          counts={counts}
          value={serviceId}
          onChange={setServiceId}
        />
        <Segmented
          options={[
            ['unread', 'Non lues'],
            ['all', 'Toutes'],
          ]}
          value={scope}
          onChange={setScope}
        />
      </FilterBar>
      <div className="flex-1 overflow-y-auto">
        {groups.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-text-light">
            <Bell className="w-6 h-6" />
            <span className="text-sm">Rien de neuf</span>
          </div>
        ) : (
          groups.map((g) => (
            <section key={g.service?.serviceId ?? 'one'}>
              {g.service && (
                <h3 className="px-[18px] pt-3 text-xs font-semibold text-text-light">
                  {g.service.name}
                </h3>
              )}
              {g.days.map((d) => (
                <div key={d.title}>
                  <h4 className="px-[18px] pt-2 pb-1 text-xs font-semibold text-text-light">
                    {d.title}
                  </h4>
                  {d.items.map((n) => (
                    <NotificationRow
                      key={n.id}
                      n={n}
                      onOpen={open}
                      onRestore={restoreDeletion}
                    />
                  ))}
                </div>
              ))}
            </section>
          ))
        )}
      </div>
      <div className="px-[18px] py-2.5 border-t border-border text-xs text-text-light flex items-center justify-between">
        <span>Conservées 30 jours</span>
        <Link
          to="/user/notifications"
          onClick={onClose}
          className="text-primary font-medium"
        >
          Préférences
        </Link>
      </div>
    </>
  )
}
