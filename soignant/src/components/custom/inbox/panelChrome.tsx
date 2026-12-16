import type { LucideIcon } from 'lucide-react'
import { type ReactNode, useState } from 'react'

import type { InboxService } from '@/queries/useInbox.ts'

// `overflow-visible` sinon le `overflow-hidden` de base de PopoverContent rognerait le calendrier du DatePicker d'echeance.
export const PANEL_CLASS =
  'w-[490px] max-w-[calc(100vw-16px)] h-[min(740px,calc(100vh-80px))] p-0 flex flex-col rounded-xl border border-border bg-white shadow-[0_16px_40px_rgba(4,24,43,.22)] overflow-visible'

export function PanelHeader({
  icon: Icon,
  title,
  count,
  action,
}: {
  icon: LucideIcon
  title: string
  count: number
  action?: ReactNode
}) {
  return (
    <div className="flex items-center gap-2 px-[18px] pt-3.5 pb-3 border-b border-border">
      <Icon className="w-[17px] h-[17px]" />
      <h2 className="text-[17px] font-bold text-foreground">{title}</h2>
      {count > 0 && (
        <span className="px-2 rounded-full bg-blue-50 text-primary text-xs font-semibold">
          {count}
        </span>
      )}
      <div className="ml-auto">{action}</div>
    </div>
  )
}

export function ServiceChips({
  services,
  counts,
  value,
  onChange,
}: {
  services: InboxService[]
  counts: Record<string, number>
  value: string
  onChange: (serviceId: string) => void
}) {
  const chip = (id: string, label: string, n?: number) => (
    <button
      key={id}
      type="button"
      aria-pressed={value === id}
      onClick={() => onChange(id)}
      className={`cursor-pointer h-[30px] px-3 shrink-0 whitespace-nowrap rounded-full text-[13px] font-medium flex items-center gap-1.5 ${value === id ? 'bg-foreground text-white' : 'border border-border bg-white text-text-dark'}`}
    >
      {label}
      {n ? (
        <span
          className={`px-1.5 rounded-full text-xs ${value === id ? 'bg-white/15' : 'bg-muted'}`}
        >
          {n}
        </span>
      ) : null}
    </button>
  )
  return (
    <div className="flex gap-[5px] overflow-x-auto min-w-0">
      {chip('all', 'Tous')}
      {services.map((s) => chip(s.serviceId, s.name, counts[s.serviceId]))}
    </div>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  stacked = false,
}: {
  options: [T, string][]
  value: T
  onChange: (v: T) => void
  stacked?: boolean
}) {
  return (
    <div
      className={`shrink-0 flex items-center gap-[5px] ${stacked ? '' : 'ml-auto'}`}
    >
      {stacked ? null : <span aria-hidden className="w-px h-5 bg-border" />}
      <div className="flex rounded-lg border border-border p-0.5">
        {options.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={value === k}
            onClick={() => onChange(k)}
            className={`cursor-pointer h-[26px] px-2.5 rounded-md text-[13px] ${value === k ? 'bg-muted font-semibold' : 'font-medium'}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

export const FilterBar = ({
  children,
  stacked = false,
}: {
  children: ReactNode
  stacked?: boolean
}) => (
  <div
    className={`flex px-[18px] py-2.5 border-b border-muted ${stacked ? 'flex-col gap-2' : 'flex-wrap items-center gap-[5px]'}`}
  >
    {children}
  </div>
)

// Le second setter ne persiste pas : un saut vers une tache ne doit pas ecraser le choix de l'utilisateur.
export function useStoredFilter<T extends string>(
  key: string,
  field: string,
  initial: T,
) {
  const [value, setValue] = useState<T>(
    () => JSON.parse(localStorage.getItem(key) ?? '{}')[field] ?? initial,
  )
  const set = (v: T) => {
    setValue(v)
    const all = JSON.parse(localStorage.getItem(key) ?? '{}')
    localStorage.setItem(key, JSON.stringify({ ...all, [field]: v }))
  }
  return [value, set, setValue] as const
}
