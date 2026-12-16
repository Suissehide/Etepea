import { Button } from '@etepea/ui/button'
import { classeSurtitre, Surtitre } from '@etepea/ui/surtitre'
import { Link, useParams } from '@tanstack/react-router'
import dayjs from 'dayjs'
import { ArrowRight, CalendarPlus, Clock, UserPlus } from 'lucide-react'
import { Fragment, type JSX, type ReactNode } from 'react'

import { famillesDe, type Section } from '../navigation/navigation.ts'
import { useOccupationSallesStore } from '../store/useOccupationSallesStore.ts'
import { usePilotagePeriodeStore } from '../store/usePilotagePeriodeStore.ts'
import MiniCalendrier from './custom/agenda/miniCalendrier.tsx'
import PanneauAgenda from './custom/agenda/panneauAgenda.tsx'
import { EncartInfosDuService } from './custom/infosDuService.tsx'
import OptionsAffichage, { type Option } from './custom/optionsAffichage.tsx'
import { SommaireDossier } from './custom/Patient/sommaireDossier.tsx'
import { PeriodPicker } from './custom/periodPicker.tsx'
import AddPatientForm from './custom/popup/addPatientForm.tsx'
import AddPatientToSlotForm from './custom/popup/addPatientToSlotForm.tsx'
import SidebarDashboardFilter from './custom/sidebar/dashboardFilter.sidebar.tsx'
import SidebarPathway from './custom/sidebar/pathway.sidebar.tsx'
import { cle, useNavigation } from './rail.tsx'

const CONTENUS: Record<string, () => JSX.Element> = {
  agenda: () => <PanneauAgenda page="agenda" />,
  semaine: () => <PanneauAgenda page="semaine" />,
  dashboardFilter: () => <SidebarDashboardFilter />,
  pathway: () => <SidebarPathway />,
  dossier: () => (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <SommaireDossier />
    </div>
  ),
}

// Interrupteurs d'affichage, en bas du panneau.
const OPTIONS: Record<string, Option[]> = {
  agenda: ['verrouilles', 'internes'],
  semaine: ['verrouilles', 'internes', 'patients'],
  planning: ['verrouillesPlanning'],
}

// Chaque écran remonte le panneau : on garde le défilement du sommaire par section.
const defilementDuSommaire = new Map<string, number>()

const TITRE_FAMILLE = `px-3 pt-4 pb-1 ${classeSurtitre()}`

// Actions rapides, en tete du panneau sur toutes les sections du service.
function ActionsRapides() {
  // Sur une fiche patient, le rendez-vous part pour ce patient.
  const { patientID } = useParams({ strict: false })
  return (
    <div className="flex flex-col gap-2 empty:hidden">
      <AddPatientToSlotForm
        patientID={patientID}
        trigger={
          <Button className="w-full gap-1.5">
            <CalendarPlus aria-hidden="true" className="w-4 h-4" />
            Nouveau rendez-vous
          </Button>
        }
      />
      <AddPatientForm
        trigger={
          <Button variant="outline" className="w-full gap-1.5 bg-white">
            <UserPlus aria-hidden="true" className="w-4 h-4" />
            Ajouter un patient
          </Button>
        }
      />
    </div>
  )
}

const LIEN_DU_SOMMAIRE =
  'group flex flex-col rounded-lg px-3 py-1.5 text-text-dark outline-none hover:bg-muted focus-visible:bg-muted aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary'

const LIENS_DU_COMPTE = [
  { to: '/user/settings', label: 'Paramètres' },
  { to: '/user/notifications', label: 'Notifications' },
] as const

// Sommaire de « Mon compte », hors de toute echelle donc hors de `NAVIGATION`.
function SommaireDuCompte() {
  return (
    <nav aria-label="Mon compte" className="flex flex-col">
      {LIENS_DU_COMPTE.map((lien) => (
        <Link key={lien.to} to={lien.to} className={LIEN_DU_SOMMAIRE}>
          <span className="text-sm font-medium">{lien.label}</span>
        </Link>
      ))}
    </nav>
  )
}

function Sommaire({ section, params }: { section: Section; params: object }) {
  const { familles } = famillesDe(section)
  return (
    <nav aria-label={section.label} className="flex flex-col">
      {familles.map((famille, index) => (
        <Fragment key={famille.nom ?? `famille-${index}`}>
          {famille.nom && <p className={TITRE_FAMILLE}>{famille.nom}</p>}
          {famille.items.map((item) => (
            <Link
              key={cle(item)}
              to={item.to}
              params={{ ...params, ...item.params }}
              className={LIEN_DU_SOMMAIRE}
            >
              <span className="text-sm font-medium">{item.label}</span>
              {item.description && (
                <span className="text-xs text-text-light group-aria-[current=page]:text-primary/80">
                  {item.description}
                </span>
              )}
            </Link>
          ))}
        </Fragment>
      ))}
    </nav>
  )
}

// Tache temporaire des Reglages (RDV de l'ancienne app) : encart ambre, avec ce qu'il reste a faire.
function Temporaires({
  section,
  params,
  rdvAReporter,
}: {
  section: Section
  params: object
  rdvAReporter?: number
}) {
  return famillesDe(section).temporaires.map((item) => (
    <Link
      key={cle(item)}
      to={item.to}
      params={{ ...params, ...item.params }}
      className="flex items-center gap-2.5 rounded-[10px] border border-yellow-300 bg-yellow-100 px-3 py-2.5 text-yellow-900 hover:bg-yellow-200 outline-none focus-visible:ring-1 focus-visible:ring-yellow-500"
    >
      <Clock aria-hidden="true" className="w-4 h-4 shrink-0" />
      <span className="flex flex-1 flex-col">
        <span className="text-sm font-semibold">{item.label}</span>
        <span className="text-xs">
          {rdvAReporter
            ? `${rdvAReporter} à reporter · temporaire`
            : 'Temporaire'}
        </span>
      </span>
      <ArrowRight aria-hidden="true" className="w-4 h-4 shrink-0" />
    </Link>
  ))
}

// L'occupation des salles se lit au jour : le calendrier remplace la période.
function JourDeLOccupation() {
  const jour = useOccupationSallesStore((state) => state.jour)
  const setJour = useOccupationSallesStore((state) => state.setJour)
  return (
    <div>
      <MiniCalendrier
        value={dayjs.utc(jour)}
        onChange={(j) => setJour(j.format('YYYY-MM-DD'))}
      />
    </div>
  )
}

function PeriodeDuPilotage() {
  const periode = usePilotagePeriodeStore((state) => state.periode)
  const setPeriode = usePilotagePeriodeStore((state) => state.setPeriode)
  return (
    <div className="flex flex-col gap-2 pt-3 border-t border-border">
      <Surtitre>Période</Surtitre>
      <div className="flex flex-col items-start gap-2">
        <PeriodPicker periode={periode} onChange={setPeriode} presets />
      </div>
    </div>
  )
}

// Sous le titre : le service et son etablissement, a defaut l'echelle ou le compte.
const sousTitreDu = ({
  courant,
  user,
  etablissement,
  service,
}: Pick<
  ReturnType<typeof useNavigation>,
  'courant' | 'user' | 'etablissement' | 'service'
>) => {
  if (service) {
    return `${service.name} · ${etablissement?.name ?? ''}`
  }
  if (etablissement) {
    return etablissement.name
  }
  return courant?.scale === 'platform'
    ? 'Plateforme'
    : `${user?.firstName ?? ''} ${user?.lastName ?? ''}`
}

export function Panneau({
  components,
  actionsDeLaPage,
  contenu,
  ouvert,
  replie,
}: {
  components: string[]
  actionsDeLaPage?: ReactNode[]
  // Contenu propre a la page, a la place du titre et du sommaire.
  contenu?: ReactNode
  // Sous `md`, le panneau est un tiroir.
  ouvert: boolean
  // A partir de `md`, le panneau se replie a largeur nulle ; la poignee est dans le layout.
  replie: boolean
}) {
  const {
    courant,
    user,
    params,
    sectionActive,
    etablissement,
    service,
    rdvAReporter,
  } = useNavigation()

  const titre = sectionActive?.label ?? (courant ? '' : 'Mon compte')
  const sousTitre = sousTitreDu({ courant, user, etablissement, service })
  const contenus = components.flatMap((key) => {
    const Contenu = CONTENUS[key]
    return Contenu ? [<Contenu key={key} />] : []
  })
  const options = components.flatMap((key) => OPTIONS[key] ?? [])

  return (
    <section
      inert={!ouvert}
      aria-label="Panneau"
      className={`z-40 md:z-auto fixed inset-y-0 left-0 md:static shrink-0 overflow-hidden bg-surface-douce border-r border-border text-sm text-text-dark transition-[transform,width] duration-300 ease-out motion-reduce:transition-none md:translate-x-0 ${
        ouvert ? 'translate-x-0' : '-translate-x-full'
      } ${replie ? 'md:w-0 md:border-r-0' : 'md:w-panneau'}`}
    >
      {/* Largeur fixe : le contenu glisse sans se recomposer pendant le repli. */}
      <div className="h-full w-[min(18rem,85vw)] md:w-panneau flex flex-col gap-3 px-3 py-4">
        {contenu ?? (
          <>
            <div className="min-w-0 pl-1">
              {/* Pas un titre : la page porte le sien, souvent le meme mot. */}
              <p className="text-lg font-bold text-foreground leading-tight">
                {titre}
              </p>
              <p className="text-xs text-text-light truncate">{sousTitre}</p>
            </div>

            {courant?.scale === 'service' &&
              sectionActive?.cle !== 'Administration' && <ActionsRapides />}
            {actionsDeLaPage && actionsDeLaPage.length > 0 && (
              <div className="flex flex-col gap-2">{actionsDeLaPage}</div>
            )}
            {components.includes('occupation') && <JourDeLOccupation />}

            {/* Chaque contenu fait défiler sa propre liste ; le sommaire défile en entier. */}
            <div className="flex flex-col flex-1 min-h-0 -mx-1">
              {contenus.length > 0 ? (
                contenus
              ) : courant ? (
                sectionActive?.groupe && (
                  <div
                    className="flex-1 min-h-0 overflow-y-auto"
                    ref={(el) => {
                      if (el) {
                        el.scrollTop =
                          defilementDuSommaire.get(sectionActive.cle) ?? 0
                      }
                    }}
                    onScroll={(e) =>
                      defilementDuSommaire.set(
                        sectionActive.cle,
                        e.currentTarget.scrollTop,
                      )
                    }
                  >
                    <Sommaire section={sectionActive} params={params} />
                  </div>
                )
              ) : (
                <SommaireDuCompte />
              )}
            </div>

            {options.length > 0 && <OptionsAffichage options={options} />}
            {sectionActive?.cle === 'Pilotage' &&
              !components.includes('occupation') &&
              !components.includes('activite') && <PeriodeDuPilotage />}
            {/* Une page qui remplit le panneau (Planning…) n'a pas besoin de l'encart. */}
            {sectionActive?.groupe && contenus.length === 0 && (
              <Temporaires
                section={sectionActive}
                params={params}
                rdvAReporter={rdvAReporter}
              />
            )}
          </>
        )}
        <EncartInfosDuService />
      </div>
    </section>
  )
}
