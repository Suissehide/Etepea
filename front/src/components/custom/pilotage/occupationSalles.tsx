import { Link } from '@tanstack/react-router'
import type { Dayjs } from 'dayjs'
import { TriangleAlert } from 'lucide-react'

import { Etiquette } from '@/components/table/etiquette.tsx'
import {
  TooltipContent,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from '@/components/ui/tooltip.tsx'
import { pourcent } from '@/libs/activityCsv.ts'
import { hexToRGBA, readableTint, tintOnWhite } from '@/libs/color.ts'
import {
  bornesCreneau,
  type Cellule,
  creneauxDuJour,
  depasseLaSalle,
  duree,
  estComplet,
  type LigneSalle,
  libellePlage,
  occupationJour,
  type Plage,
  resume,
} from '@/libs/occupationSalles.ts'
import {
  getBookedPatientCount,
  getSlotCapacity,
} from '@/libs/slotAvailability.ts'
import { cn } from '@/libs/utils.ts'
import { useLocationKinds } from '@/queries/useLocation.ts'
import type { Location } from '@/types/location.ts'
import type { Slot } from '@/types/slot.ts'

const rouge = (p: number) =>
  `color-mix(in oklab, var(--color-destructive) ${p}%, transparent)`

// Même principe que la carte des absences : la teinte suit le taux, le pourcentage reste écrit.
const teinte = (taux: number) => rouge(Math.round(5 + taux * 35))

function TypeSalle({ salle }: { salle: Location }) {
  const { tonDe } = useLocationKinds()
  return salle.kind ? (
    <Etiquette ton={tonDe(salle.kind)} className="px-1.5 py-0">
      {salle.kind}
    </Etiquette>
  ) : null
}

function Chiffre({
  titre,
  valeur,
  detail,
  alerte,
}: {
  titre: string
  valeur: string
  detail: string
  alerte?: boolean
}) {
  return (
    <div
      className={cn(
        'flex-1 min-w-[180px] rounded-[10px] border px-3.5 py-3',
        alerte
          ? 'border-destructive/30 bg-destructive/5'
          : 'border-border bg-carte',
      )}
    >
      <div className="text-xs font-semibold text-text-light">{titre}</div>
      <div className="mt-0.5 truncate text-[26px] font-bold text-foreground">
        {valeur}
      </div>
      <div className="truncate text-xs text-text-light">{detail}</div>
    </div>
  )
}

const creneaux = (n: number) => `${n} créneau${n > 1 ? 'x' : ''}`

function Case({
  c,
  libelle,
  plage,
  onOuvrir,
}: {
  c: Cellule
  libelle: string
  plage: Plage
  onOuvrir: () => void
}) {
  if (c.creneaux === 0) {
    return (
      <button
        type="button"
        onClick={onOuvrir}
        aria-label={`${libelle} : aucun créneau`}
        className="flex h-10 w-full cursor-pointer items-center justify-center text-text-sidebar"
      >
        ·
      </button>
    )
  }
  return (
    <TooltipRoot>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onOuvrir}
          className={cn(
            'flex h-10 w-full cursor-pointer items-center justify-center text-[13px] text-foreground',
            c.taux >= 0.9 ? 'font-bold' : c.taux >= 0.75 && 'font-semibold',
          )}
          style={{ backgroundColor: teinte(c.taux) }}
        >
          {pourcent(c.taux)}
        </button>
      </TooltipTrigger>
      <TooltipContent className="border-0 bg-foreground px-3 py-2.5 text-xs leading-normal text-white">
        <b>{libelle}</b>
        <br />
        {duree(c.minutes)} occupées sur {duree(plage.fin - plage.debut)} (
        {libellePlage(plage)})
        <br />
        {creneaux(c.creneaux)}
        {c.places > 0 && `, ${c.inscrits} inscrits pour ${c.places} places`}
        {c.complets > 0 && (
          <>
            <br />
            <span className="text-red-300">
              {creneaux(c.complets)} complet{c.complets > 1 && 's'}
            </span>
          </>
        )}
        <br />
        <span className="text-blue-300">Voir la journée →</span>
      </TooltipContent>
    </TooltipRoot>
  )
}

export function SemaineSalles({
  lignes,
  lundi,
  plage,
  onOuvrirJour,
}: {
  lignes: LigneSalle[]
  lundi: Dayjs
  plage: Plage
  onOuvrirJour: (jour: Dayjs) => void
}) {
  const r = resume(lignes)
  const jours = lignes[0]?.jours.map((_, i) => lundi.add(i, 'day')) ?? []

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Chiffre
          titre="Occupation moyenne"
          valeur={pourcent(r.moyenne)}
          detail={`des salles utilisées, ${libellePlage(plage)}`}
        />
        <Chiffre
          titre="Salle la plus chargée"
          valeur={r.plusChargee?.salle.name ?? 'Aucune'}
          detail={
            r.plusChargee
              ? `${pourcent(r.plusChargee.semaine.taux)} sur la semaine`
              : 'aucun créneau cette semaine'
          }
          alerte={(r.plusChargee?.semaine.taux ?? 0) >= 0.75}
        />
        <Chiffre
          titre="Créneaux complets"
          valeur={String(r.complets)}
          detail="inscrits = places"
        />
        <Chiffre
          titre="Salles jamais utilisées"
          valeur={String(r.jamaisUtilisees.length)}
          detail={
            r.jamaisUtilisees.map((l) => l.salle.name).join(', ') ||
            'toutes servent'
          }
        />
      </div>

      <TooltipProvider>
        <div className="overflow-auto rounded-[10px] border border-border bg-carte">
          <table className="w-full min-w-[860px] border-collapse text-[13px] tabular-nums">
            <thead>
              <tr className="bg-surface-douce text-xs text-text-light">
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Salle
                </th>
                <th scope="col" className="w-16 px-3 py-2 font-semibold">
                  Places
                </th>
                {jours.map((j) => (
                  <th
                    key={j.toISOString()}
                    scope="col"
                    className="w-[110px] py-2 text-center font-semibold capitalize"
                  >
                    {j.format('ddd DD').replace('.', '')}
                  </th>
                ))}
                <th
                  scope="col"
                  className="w-24 px-3 py-2 text-right font-semibold"
                >
                  Semaine
                </th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.salle.id} className="border-t border-muted">
                  <th scope="row" className="h-10 px-3 text-left font-normal">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-semibold text-foreground">
                        {l.salle.name}
                      </span>
                      <TypeSalle salle={l.salle} />
                    </span>
                  </th>
                  <td className="px-3 text-center text-text-light">
                    {l.salle.capacity ?? ''}
                  </td>
                  {l.jours.map((c, i) => {
                    const jour = jours[i] as Dayjs
                    return (
                      <td
                        key={jour.toISOString()}
                        className="border-l border-muted p-0"
                      >
                        <Case
                          c={c}
                          libelle={`${l.salle.name}, ${jour.format('dddd DD')}`}
                          plage={plage}
                          onOuvrir={() => onOuvrirJour(jour)}
                        />
                      </td>
                    )
                  })}
                  <td className="border-l border-border px-3 text-right font-bold text-foreground">
                    {pourcent(l.semaine.taux)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </TooltipProvider>
    </>
  )
}

const HAUTEUR = 600
const LARGEUR_COLONNE = 142
// Le haut de la grille et la hauteur d'une minute, d'après la plage affichée.
const echelle = (plage: Plage) => ({
  parMinute: HAUTEUR / (plage.fin - plage.debut),
  heures: Array.from(
    { length: (plage.fin - plage.debut) / 60 - 1 },
    (_, i) => plage.debut / 60 + i + 1,
  ),
})

function Carte({ slot, plage }: { slot: Slot; plage: Plage }) {
  const { debut, fin } = bornesCreneau(slot)
  const { parMinute } = echelle(plage)
  const haut = Math.max(debut, plage.debut)
  const bas = Math.min(fin, plage.fin)
  if (bas <= haut) {
    return null
  }
  const complet = estComplet(slot)
  const couleur = slot.color ?? '#94a3b8'
  const heure = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  return (
    <div
      className="absolute inset-x-[3px] flex flex-col gap-0.5 overflow-hidden rounded-md px-1.5 py-1"
      style={{
        top: (haut - plage.debut) * parMinute + 1.5,
        height: (bas - haut) * parMinute - 3,
        // Même rendu que les créneaux du Dashboard (styleHero, « clair ») : fond pâle,
        // bordure de la couleur du créneau, texte de la couleur assombrie.
        backgroundColor: tintOnWhite(couleur, 0.15),
        color: readableTint(couleur, 0.15),
        boxShadow: `inset 0 0 0 1px ${hexToRGBA(couleur, 0.6)}`,
      }}
    >
      <span className="text-[10.5px] opacity-80">
        {heure(debut)} – {heure(fin)}
      </span>
      <span className="text-xs font-bold leading-tight">
        {slot.thematic ?? slot.description ?? 'Créneau'}
      </span>
      {!slot.isIndividual && (
        <span
          className={cn(
            'self-start rounded-full px-1.5 py-px text-[10.5px] font-bold',
            complet ? 'bg-destructive text-white' : 'bg-white text-foreground',
          )}
        >
          {getBookedPatientCount(slot)}/{getSlotCapacity(slot)}
          {complet && ' complet'}
        </span>
      )}
      <span className="truncate text-[11px] opacity-80">
        {slot.soignants.map((s) => s.name).join(', ')}
      </span>
    </div>
  )
}

export function JourSalles({
  slots,
  salles,
  jour,
  plage,
  peutAjuster,
}: {
  slots: Slot[]
  salles: Location[]
  jour: Dayjs
  plage: Plage
  peutAjuster: boolean
}) {
  const { parMinute, heures } = echelle(plage)
  const depassements = salles.flatMap((salle) =>
    creneauxDuJour(slots, salle.id, jour)
      .filter((slot) => depasseLaSalle(slot, salle))
      .map((slot) => ({ salle, slot })),
  )

  return (
    <>
      {depassements.map(({ salle, slot }) => (
        <div
          key={slot.id}
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900"
        >
          <TriangleAlert
            aria-hidden
            className="size-3.5 shrink-0 text-amber-700"
          />
          <span>
            {salle.name} : le créneau de {slot.startDate.slice(11, 16)} propose{' '}
            {getSlotCapacity(slot)} places pour une salle de {salle.capacity}.{' '}
            {peutAjuster && (
              <Link
                to="/e/$establishmentId/s/$serviceId/planning"
                from="/e/$establishmentId/s/$serviceId/occupation-salles"
                search={{ date: jour.format('YYYY-MM-DD') }}
                className="font-bold underline-offset-2 hover:underline"
              >
                Ajuster le créneau
              </Link>
            )}
          </span>
        </div>
      ))}

      {salles.length === 0 ? (
        <p className="text-text-light">Aucune salle à afficher ce jour.</p>
      ) : (
        <div className="overflow-auto rounded-[10px] border border-border bg-carte">
          <div className="flex w-max min-w-full border-b border-border bg-surface-douce">
            <div className="w-12 shrink-0" />
            {salles.map((salle) => {
              const taux = occupationJour(slots, salle.id, jour, plage).taux
              return (
                <div
                  key={salle.id}
                  className="flex flex-1 flex-col gap-[3px] border-l border-border px-2.5 py-2"
                  style={{ minWidth: LARGEUR_COLONNE }}
                >
                  <span className="truncate text-[13px] font-bold text-foreground">
                    {salle.name}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <TypeSalle salle={salle} />
                    {salle.capacity && (
                      <span className="text-[11px] text-text-light">
                        {salle.capacity} places
                      </span>
                    )}
                  </span>
                  <span className="h-[5px] overflow-hidden rounded-[3px] bg-muted">
                    <span
                      className="block h-full bg-destructive"
                      style={{
                        width: `${Math.round(taux * 100)}%`,
                        opacity: taux >= 0.5 ? 0.75 : 0.4,
                      }}
                    />
                  </span>
                  <span className="text-[11px] text-text-light">
                    {pourcent(taux)} occupée
                  </span>
                </div>
              )
            })}
          </div>
          <div className="flex w-max min-w-full">
            <div className="relative w-12 shrink-0" style={{ height: HAUTEUR }}>
              {heures.map((h) => (
                <span
                  key={h}
                  className="absolute right-2 -translate-y-1/2 text-[11px] text-text-sidebar"
                  style={{ top: (h * 60 - plage.debut) * parMinute }}
                >
                  {h}h
                </span>
              ))}
            </div>
            {salles.map((salle) => (
              <div
                key={salle.id}
                className="relative flex-1 border-l border-border"
                style={{ minWidth: LARGEUR_COLONNE, height: HAUTEUR }}
              >
                {heures.map((h) => (
                  <div
                    key={h}
                    className="absolute inset-x-0 border-t border-muted"
                    style={{ top: (h * 60 - plage.debut) * parMinute }}
                  />
                ))}
                {creneauxDuJour(slots, salle.id, jour).map((slot) => (
                  <Carte key={slot.id} slot={slot} plage={plage} />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
