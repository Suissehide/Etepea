import { createFileRoute, redirect } from '@tanstack/react-router'
import dayjs, { type Dayjs } from 'dayjs'
import { Info } from 'lucide-react'
import { useState } from 'react'

import {
  BarreCalendrier,
  type ControleurBarre,
  SEGMENT,
  SEGMENTS,
} from '@/components/custom/Calendar/barreCalendrier.tsx'
import CalendarDatePickerButton from '@/components/custom/Calendar/calendarDatePickerButton.tsx'
import {
  JourSalles,
  SemaineSalles,
} from '@/components/custom/pilotage/occupationSalles.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { SqueletteCartes } from '@/components/ui/skeleton.tsx'
import { Switch } from '@/components/ui/switch.tsx'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggleGroup.tsx'
import { can, useCan } from '@/hooks/useCan.ts'
import {
  creneauxDuJour,
  JOURS_OUVRES,
  libellePlage,
  occupationSemaine,
  type Plage,
  plageOuverture,
} from '@/libs/occupationSalles.ts'
import { useLocationKinds, useLocationQueries } from '@/queries/useLocation.ts'
import { usePlanningCycleQueries } from '@/queries/usePlanningCycle.ts'
import { useSlotsInRangeQuery } from '@/queries/useSlot.ts'
import { useOccupationSallesStore } from '@/store/useOccupationSallesStore.ts'
import { PLANNING_EDIT_KEYS } from '@/utils/permissions.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'
import { libelleSemaineDu } from '@/utils/weekCycle.ts'

export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/occupation-salles',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'activity:read')) {
      throw redirect({
        to: '/e/$establishmentId/s/$serviceId/agenda',
        params,
      })
    }
  },
  component: OccupationSallesPage,
})

type Vue = 'semaine' | 'jour'

const VUES = {
  semaine: {
    pas: 7,
    unite: 'isoWeek',
    titre: 'Occupation des salles',
    aide: (plage: Plage) =>
      `Part de la plage d'ouverture (${libellePlage(plage)}, du premier au dernier créneau de la semaine) où la salle accueille un créneau.`,
    precedent: 'Semaine précédente',
    suivant: 'Semaine suivante',
  },
  jour: {
    pas: 1,
    unite: 'day',
    titre: 'Occupation des salles, jour',
    aide: () =>
      'Une colonne par salle ; sur chaque créneau, inscrits / places.',
    precedent: 'Jour précédent',
    suivant: 'Jour suivant',
  },
} as const

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// Le week-end ne compte pas : on saute au jour ouvré voisin.
const jourOuvre = (jour: Dayjs, sens: 1 | -1): Dayjs =>
  jour.isoWeekday() > JOURS_OUVRES
    ? jourOuvre(jour.add(sens, 'day'), sens)
    : jour

function OccupationSallesPage() {
  const aujourdhui = jourOuvre(dayjs.utc().startOf('day'), 1)
  const [vue, setVue] = useState<Vue>('jour')
  const jourChoisi = useOccupationSallesStore((state) => state.jour)
  const enregistrerJour = useOccupationSallesStore((state) => state.setJour)
  const jour = jourOuvre(dayjs.utc(jourChoisi), 1)
  const setJour = (j: Dayjs | ((j: Dayjs) => Dayjs)) =>
    enregistrerJour(
      (typeof j === 'function' ? j(jour) : j).format('YYYY-MM-DD'),
    )
  const [type, setType] = useState<string>('toutes')
  const [masquerVides, setMasquerVides] = useState(true)
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)

  const lundi = jour.isoWeekday(1)
  const { slots: slotsCharges, isPending: slotsEnCours } = useSlotsInRangeQuery(
    {
      from: lundi.format('YYYY-MM-DD'),
      to: lundi.add(JOURS_OUVRES, 'day').format('YYYY-MM-DD'),
    },
  )
  const { locations, isPending: sallesEnCours } = useLocationQueries()
  const { planningCycle } = usePlanningCycleQueries()
  const peutAjuster = useCan(PLANNING_EDIT_KEYS)

  const salles = (locations ?? []).filter(
    (salle) => type === 'toutes' || salle.kind === type,
  )
  const slots = slotsCharges ?? []
  const plage = plageOuverture(slots)
  const lignes = occupationSemaine(slots, salles, lundi, plage)
  const sallesDuJour = salles.filter(
    (salle) =>
      !masquerVides || creneauxDuJour(slots, salle.id, jour).length > 0,
  )

  const v = VUES[vue]
  const controleur: ControleurBarre = {
    prev: () => setJour((j) => jourOuvre(j.subtract(v.pas, 'day'), -1)),
    next: () => setJour((j) => jourOuvre(j.add(v.pas, 'day'), 1)),
    today: () => setJour(aujourdhui),
    changeView: (type) => setVue(type as Vue),
    view: {
      type: vue,
      title:
        vue === 'semaine'
          ? `${libelleSemaineDu(lundi, planningCycle)} · ${lundi.format('DD')} – ${lundi.add(JOURS_OUVRES - 1, 'day').format('DD MMMM')}`
          : majuscule(jour.format('dddd D MMMM')),
    },
    getButtonState: () => ({
      prev: { text: '', hint: v.precedent, isDisabled: false },
      next: { text: '', hint: v.suivant, isDisabled: false },
      today: {
        text: "Aujourd'hui",
        hint: "Aujourd'hui",
        isDisabled: jour.isSame(aujourdhui, v.unite),
      },
    }),
  }

  return (
    <DashboardLayout components={['occupation']}>
      <div className="relative flex-1 min-h-0 w-full">
        <div className="flex max-w-[1320px] flex-col gap-3.5">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-bold text-foreground">{v.titre}</h1>
            <p className="flex items-center gap-1.5 text-[13px] text-text-light">
              <Info aria-hidden className="size-3.5" />
              {v.aide(plage)}
            </p>
          </div>

          <BarreCalendrier
            controller={controleur}
            onChoisirDate={setAnchorEl}
            className="pb-0"
            vues={[
              { type: 'semaine', libelle: 'Semaine' },
              { type: 'jour', libelle: 'Jour' },
            ]}
            filtres={
              <Filtres
                type={type}
                setType={setType}
                masquerVides={vue === 'jour' ? masquerVides : undefined}
                setMasquerVides={setMasquerVides}
              />
            }
          />
          <CalendarDatePickerButton
            anchorEl={anchorEl}
            setAnchorEl={setAnchorEl}
            value={anchorEl ? jour : undefined}
            semaine={vue === 'semaine'}
            cycle={planningCycle}
            semainesInterdites={planningCycle?.forbiddenWeekStarts ?? []}
            onChange={(date) => {
              if (date) {
                setJour(jourOuvre(dayjs.utc(date.format('YYYY-MM-DD')), 1))
              }
              setAnchorEl(null)
            }}
          />

          {slotsEnCours || sallesEnCours ? (
            <SqueletteCartes />
          ) : (locations ?? []).length === 0 ? (
            <p className="text-text-light">
              Aucune salle dans ce service. Ajoutez-en depuis Réglages, Salles.
            </p>
          ) : vue === 'semaine' ? (
            <SemaineSalles
              lignes={lignes}
              lundi={lundi}
              plage={plage}
              onOuvrirJour={(j) => {
                setJour(j)
                setVue('jour')
              }}
            />
          ) : (
            <JourSalles
              slots={slots}
              salles={sallesDuJour}
              jour={jour}
              plage={plage}
              peutAjuster={peutAjuster}
            />
          )}
        </div>
      </div>
    </DashboardLayout>
  )
}

function Filtres({
  type,
  setType,
  masquerVides,
  setMasquerVides,
}: {
  type: string
  setType: (type: string) => void
  /** Absent : l'interrupteur n'a pas lieu d'être (vue semaine). */
  masquerVides?: boolean
  setMasquerVides: (masquer: boolean) => void
}) {
  const { kinds } = useLocationKinds()
  return (
    <>
      <span className="text-[13px] text-text-light">Type</span>
      <ToggleGroup
        className={SEGMENTS}
        value={type}
        onValueChange={(t) => t && setType(t)}
      >
        <ToggleGroupItem value="toutes" className={`${SEGMENT} h-[30px]`}>
          Toutes
        </ToggleGroupItem>
        {kinds.map((kind) => (
          <ToggleGroupItem
            key={kind}
            value={kind}
            className={`${SEGMENT} h-[30px]`}
          >
            {kind}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {masquerVides !== undefined && (
        <span className="ml-2 flex items-center gap-1.5 text-[13px] text-text-light">
          <Switch
            id="masquer-salles-vides"
            checked={masquerVides}
            onCheckedChange={setMasquerVides}
          />
          <label htmlFor="masquer-salles-vides" className="cursor-pointer">
            Masquer les salles vides
          </label>
        </span>
      )}
    </>
  )
}
