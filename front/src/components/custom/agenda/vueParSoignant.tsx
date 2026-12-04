import dayjs from 'dayjs'
import { Lock, Users } from 'lucide-react'

import { styleSoignant } from '../../../libs/color.ts'
import { cn, type DaySlotRow } from '../../../libs/utils.ts'
import type { Soignant } from '../../../types/soignant.ts'
import { formatRange } from './slotRange.tsx'

const HEURE_PX = 64

const minutes = (date: string) => {
  const d = dayjs.utc(date)
  return d.hour() * 60 + d.minute()
}

// Créneaux qui se chevauchent : côte à côte, chacun sur la première voie libre de son groupe.
// Rangées par heure de début. `voies` : le nombre de voies du groupe de chaque créneau.
export const disposer = (rows: DaySlotRow[]) => {
  const voie = new Map<string, number>()
  const voies = new Map<string, number>()
  let fins: number[] = []
  let groupe: string[] = []
  const fermer = () => {
    for (const id of groupe) {
      voies.set(id, fins.length)
    }
  }
  for (const row of rows) {
    const debut = minutes(row.startDate)
    if (fins.length > 0 && Math.max(...fins) <= debut) {
      fermer()
      fins = []
      groupe = []
    }
    const libre = fins.findIndex((fin) => fin <= debut)
    const v = libre === -1 ? fins.length : libre
    fins[v] = minutes(row.endDate)
    voie.set(row.id, v)
    groupe.push(row.id)
  }
  fermer()
  return { voie, voies }
}

const remplissage = (row: DaySlotRow) =>
  row.isIndividual
    ? `${row.patients.length} RDV`
    : `${row.patients.length}/${row.capacity}`

type Colonne = { soignant: Soignant | null; rows: DaySlotRow[] }

// La journée en colonnes, une par soignant affiché, comme un planning de ressources.
export default function VueParSoignant({
  colonnes,
  soignantIDs,
  onOuvrir,
  onReserver,
  estCible,
}: {
  colonnes: Colonne[]
  soignantIDs: string[]
  // Le rendez-vous s'il y en a un, sinon une réservation si le créneau en prend encore.
  onOuvrir: (row: DaySlotRow) => void
  onReserver: (row: DaySlotRow) => void
  estCible: (row: DaySlotRow) => boolean
}) {
  const rows = colonnes.flatMap((c) => c.rows)
  const debut = Math.min(
    8,
    ...rows.map((r) => Math.floor(minutes(r.startDate) / 60)),
  )
  const fin = Math.max(
    18,
    ...rows.map((r) => Math.ceil(minutes(r.endDate) / 60)),
  )
  const heures = Array.from({ length: fin - debut }, (_, i) => debut + i)
  const hauteur = (fin - debut) * HEURE_PX

  return (
    <div className="flex-1 min-h-0 overflow-auto rounded-lg border border-border">
      <div
        className="grid min-w-fit"
        style={{
          gridTemplateColumns: `3.5rem repeat(${colonnes.length}, minmax(10rem, 1fr))`,
        }}
      >
        <div className="sticky top-0 z-10 border-b border-border bg-white" />
        {colonnes.map(({ soignant }) => (
          <div
            key={soignant?.id ?? 'sans-soignant'}
            className="sticky top-0 z-10 flex items-center justify-center gap-2 border-b border-l border-border bg-white px-2 py-2.5 text-sm font-semibold text-text-dark"
          >
            <span
              aria-hidden="true"
              className="w-2 h-2 shrink-0 rounded-full bg-text-light"
              style={{
                backgroundColor: soignant
                  ? styleSoignant(soignant.id, soignantIDs)?.borderColor
                  : undefined,
              }}
            />
            <span className="truncate">
              {soignant?.name ?? 'Sans soignant'}
            </span>
          </div>
        ))}

        <div className="relative" style={{ height: hauteur }}>
          {heures.map((h, i) => (
            <span
              key={h}
              className="absolute right-2 -translate-y-1/2 text-xs text-text-light first:translate-y-0"
              style={{ top: i * HEURE_PX }}
            >
              {h}h
            </span>
          ))}
        </div>
        {colonnes.map(({ soignant, rows: colonne }) => {
          const { voie: voieDe, voies } = disposer(colonne)
          const style = soignant
            ? styleSoignant(soignant.id, soignantIDs)
            : undefined
          return (
            <div
              key={soignant?.id ?? 'sans-soignant'}
              className="relative border-l border-border"
              style={{
                height: hauteur,
                backgroundImage: `repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px ${HEURE_PX}px)`,
              }}
            >
              {colonne.map((row) => {
                const haut =
                  ((minutes(row.startDate) - debut * 60) / 60) * HEURE_PX
                const duree =
                  ((minutes(row.endDate) - minutes(row.startDate)) / 60) *
                  HEURE_PX
                const voie = voieDe.get(row.id) ?? 0
                const total = voies.get(row.id) ?? 1
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() =>
                      row.appointmentId
                        ? onOuvrir(row)
                        : row.canBook && onReserver(row)
                    }
                    title={`${formatRange(row)} · ${row.thematic}`}
                    className={cn(
                      'absolute flex flex-col items-start overflow-hidden rounded-lg border bg-muted px-2 py-1 text-left text-xs cursor-pointer hover:brightness-95',
                      estCible(row) && 'ring-2 ring-primary',
                    )}
                    style={{
                      ...style,
                      top: haut + 2,
                      height: Math.max(duree - 4, 20),
                      left: `calc(${(voie / total) * 100}% + 4px)`,
                      width: `calc(${100 / total}% - 8px)`,
                    }}
                  >
                    <span className="flex w-full items-center gap-1 font-semibold text-sm leading-tight">
                      <span className="truncate">{row.thematic}</span>
                      {row.closed === 'locked' && (
                        <Lock
                          aria-label="Verrouillé"
                          className="w-3 h-3 shrink-0"
                        />
                      )}
                    </span>
                    <span className="opacity-80">{formatRange(row)}</span>
                    <span className="flex items-center gap-1 opacity-80">
                      <Users aria-hidden="true" className="w-3 h-3" />
                      {remplissage(row)}
                    </span>
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}
