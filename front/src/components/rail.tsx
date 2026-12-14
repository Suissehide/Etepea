import {
  Link,
  useMatchRoute,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import {
  Bell,
  Check,
  Globe,
  LogOut,
  Search,
  Settings,
  SlidersHorizontal,
} from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'

import { LogoMark } from '@/components/custom/logo'
import { ClearButton } from '@/components/ui/clearButton.tsx'
import { useAVerifier } from '../hooks/useAVerifier.ts'
import { can, estCoordinateur } from '../hooks/useCan.ts'
import { tenantKey } from '../hooks/useTenantSwitch.ts'
import {
  type CurrentScale,
  famillesDe,
  NAVIGATION,
  type NavItem,
  type Section,
  sections,
  useCurrentScale,
} from '../navigation/navigation.ts'
import { useLogout } from '../queries/useAuth.ts'
import { useIndicatorSetsQuery } from '../queries/useIndicatorSet.ts'
import { useLegacyAppointmentsQuery } from '../queries/useLegacyAppointment.ts'
import { useAuthStore } from '../store/useAuthStore.ts'
import type { User } from '../types/auth.ts'
import {
  accessibleCouples,
  accessibleDestinations,
  administeredEstablishments,
  serviceDeRetour,
} from '../utils/tenantContext.ts'
import { grouperDestinations } from './custom/destinations.tsx'
import { Inbox } from './custom/inbox/inbox.tsx'
import {
  PopoverAnchor,
  PopoverClose,
  PopoverContent,
  PopoverMenuItem,
  PopoverRoot,
  PopoverSeparator,
  PopoverTrigger,
} from './ui/popover.tsx'
import { Surtitre } from './ui/surtitre.tsx'

// Rail d'icones (maquette 26b, 2026-12-04) : remplace la barre du haut. Les sections viennent de
// la table `NAVIGATION` de l'echelle de la ROUTE (`useCurrentScale`, jamais le store), filtrees
// par le role ; une section sans ecran autorise disparait.

// Les entrees depliees d'un meme modele partagent `to` : le jeu les distingue.
export const cle = (item: NavItem) => `${item.to}${item.params?.setId ?? ''}`

export function useNavigation() {
  const matchRoute = useMatchRoute()
  // La route RÉELLEMENT atteinte, pas un motif : `matchRoute('/super-admin/$establishmentId')`
  // matche aussi `/super-admin/access-log`.
  const feuille = useRouterState({ select: (s) => s.matches.at(-1)?.fullPath })
  const courant = useCurrentScale()
  // Le store ne decide jamais de l'ECHELLE, seulement des ecrans que le role autorise.
  const context = useAuthStore((state) => state.context)
  // `can` lit le rôle simulé : le rail se redessine quand il change.
  useAuthStore((state) => state.voirEnTantQue)
  const user = useAuthStore((state) => state.user)

  const params =
    courant?.scale === 'service'
      ? {
          establishmentId: courant.establishmentId,
          serviceId: courant.serviceId,
        }
      : courant?.scale === 'establishment'
        ? { establishmentId: courant.establishmentId }
        : {}

  // Garde de ROUTE, comme les jeux : un 404 (fonctionnalite eteinte) rend null.
  const legacyRdvPermis =
    courant?.scale === 'service' &&
    can(context, 'appointment:create') &&
    estCoordinateur(user, context)
  const { data: legacyRdv } = useLegacyAppointmentsQuery(legacyRdvPermis)
  const rdvAReporter = (legacyRdvPermis ? legacyRdv : undefined)?.filter(
    (rdv) => !rdv.reportedAt,
  ).length
  const visible = (item: NavItem) =>
    courant?.scale === 'platform'
      ? user?.isSuperAdmin === true
      : (item.permission === undefined || can(context, item.permission)) &&
        (item.feature !== 'legacy-rdv' || (legacyRdvPermis && !!legacyRdv))

  // Garde de ROUTE : hors service, aucune requete.
  const { sets } = useIndicatorSetsQuery(
    courant?.scale === 'service' && can(context, 'stats:read'),
  )
  const deplier = (item: NavItem): NavItem[] =>
    item.parJeu
      ? (sets ?? []).map((set) => ({
          ...item,
          label: set.name,
          params: { setId: set.id },
        }))
      : [item]

  const lesSections = courant
    ? sections(NAVIGATION[courant.scale].filter(visible).flatMap(deplier))
    : []

  const estActif = (item: NavItem) =>
    !!matchRoute({
      to: item.to,
      params: { ...params, ...item.params },
      fuzzy: item.matchPrefix ?? false,
    }) || (item.activeAlso ?? []).some((to) => to === feuille)

  const sectionActive = lesSections.find((s) => s.items.some(estActif))
  const itemActif = sectionActive?.items.find(estActif)

  const etablissement =
    courant && courant.scale !== 'platform'
      ? user?.establishments.find((e) => e.id === courant.establishmentId)
      : undefined
  const service =
    courant?.scale === 'service'
      ? etablissement?.services.find((s) => s.id === courant.serviceId)
      : undefined

  return {
    courant,
    user,
    context,
    params,
    sections: lesSections,
    estActif,
    sectionActive,
    itemActif,
    etablissement,
    service,
    rdvAReporter,
  }
}

// --- Derniere page visitee des sections a menu (Reglages, Pilotage) ---------------------------

const cleDerniere = (section: string) => `etepea.derniere-page.${section}`

// La derniere page visitee si le role la voit encore, sinon la premiere de la section.
export const cibleDe = (section: Section): NavItem => {
  const memo = localStorage.getItem(cleDerniere(section.cle))
  return (
    section.items.find((item) => cle(item) === memo) ??
    (section.items[0] as NavItem)
  )
}

function useRetenirDernierePage(
  section: Section | undefined,
  item: NavItem | undefined,
) {
  const cleSection = section?.groupe ? section.cle : undefined
  const cleItem = item ? cle(item) : undefined
  useEffect(() => {
    if (cleSection && cleItem) {
      localStorage.setItem(cleDerniere(cleSection), cleItem)
    }
  }, [cleSection, cleItem])
}

// --- Badge du service -------------------------------------------------------------------------

const TEINTES = [
  ['#fce7f3', '#be185d'],
  ['#dbeafe', '#1d4ed8'],
  ['#dcfce7', '#15803d'],
  ['#fef3c7', '#b45309'],
  ['#ede9fe', '#6d28d9'],
  ['#cffafe', '#0e7490'],
] as const

// Une teinte stable par service, tiree de son identifiant.
export const teinteDe = (id: string) => {
  let somme = 0
  for (const caractere of id) {
    somme = (somme * 31 + caractere.charCodeAt(0)) >>> 0
  }
  return TEINTES[somme % TEINTES.length] as readonly [string, string]
}

// « Cardiologie » donne CA, « Soins de suite » SS.
export const initiales = (nom: string) => {
  const mots = nom.split(/[\s'’-]+/).filter((mot) => mot.length > 2)
  const [premier, second] = mots.length > 0 ? mots : [nom]
  return (
    second ? `${premier?.[0]}${second[0]}` : (premier ?? '').slice(0, 2)
  ).toUpperCase()
}

function PointAVerifier({ className }: { className: string }) {
  return (
    <span
      title="Points de configuration à vérifier"
      className={`w-2.5 h-2.5 rounded-full bg-a-saisir ring-2 ring-background shrink-0 ${className}`}
    >
      <span className="sr-only">Points de configuration à vérifier</span>
    </span>
  )
}

export function Pastille({
  id,
  nom,
  className = 'w-7 h-7 text-[11px]',
}: {
  id: string
  nom: string
  className?: string
}) {
  const [fond, texte] = teinteDe(id)
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: fond, color: texte }}
      className={`shrink-0 rounded-md flex items-center justify-center font-bold ${className}`}
    >
      {initiales(nom)}
    </span>
  )
}

type Affiche = {
  etablissement: User['establishments'][number]
  service: User['establishments'][number]['services'][number] | undefined
}

// Le service du badge : celui de la route sur une echelle service ; sinon le service de retour
// (dans l'etablissement administre, s'il y en a un) ; a defaut, le premier etablissement administre.
export const aAfficher = (
  user: User | null,
  courant: CurrentScale | null,
): Affiche | null => {
  const etablissementDe = (id: string | undefined) =>
    user?.establishments.find((e) => e.id === id)
  if (courant?.scale === 'service') {
    const etablissement = etablissementDe(courant.establishmentId)
    return etablissement
      ? {
          etablissement,
          service: etablissement.services.find(
            (s) => s.id === courant.serviceId,
          ),
        }
      : null
  }
  const retour = serviceDeRetour(
    user,
    courant?.scale === 'establishment' ? courant.establishmentId : undefined,
  )
  const etablissement =
    etablissementDe(
      courant?.scale === 'establishment'
        ? courant.establishmentId
        : retour?.establishmentId,
    ) ?? administeredEstablishments(user)[0]
  if (!etablissement) {
    return null
  }
  return {
    etablissement,
    service: etablissement.services.find((s) => s.id === retour?.serviceId),
  }
}

// Changer de service garde la section ; un jeu d'indicateurs n'a pas d'equivalent ailleurs.
const ecranEquivalent = (item: NavItem | undefined) =>
  item?.to.startsWith('/e/$establishmentId/s/$serviceId') && !item.params
    ? item.to
    : '/e/$establishmentId/s/$serviceId/agenda'

export function BadgeDuService() {
  const { user, courant, itemActif } = useNavigation()
  const router = useRouter()
  const [recherche, setRecherche] = useState('')
  // Pastille « À vérifier » (MDS-60) : l'établissement de la route, s'il est administré.
  const etablissementCourant =
    courant && courant.scale !== 'platform' ? courant.establishmentId : ''
  const aVerifier =
    useAVerifier(etablissementCourant, {
      enabled: administeredEstablishments(user).some(
        (e) => e.id === etablissementCourant,
      ),
      staleTime: 5 * 60_000,
    }).length > 0
  const affiche = aAfficher(user, courant)
  if (!affiche) {
    return null
  }
  const { etablissement, service } = affiche
  const nom = service?.name ?? etablissement.name
  const pastille = (
    <Pastille
      id={service?.id ?? etablissement.id}
      nom={nom}
      className="w-11 h-11 text-[15px] rounded-xl"
    />
  )
  const administres = administeredEstablishments(user)
  const total = accessibleCouples(user).length

  if (total <= 1 && administres.length === 0 && !user?.isSuperAdmin) {
    return (
      <span title={nom}>
        {pastille}
        <span className="sr-only">{nom}</span>
      </span>
    )
  }

  const filtre = recherche.trim().toLocaleLowerCase('fr')
  const groupes = grouperDestinations(accessibleDestinations(user))
    .filter((groupe) => groupe.titre !== null)
    .map((groupe) => ({
      ...groupe,
      destinations: groupe.destinations.flatMap((d) =>
        d.kind === 'service' &&
        (!filtre ||
          `${d.establishment.name} ${d.service.name}`
            .toLocaleLowerCase('fr')
            .includes(filtre))
          ? [d]
          : [],
      ),
    }))
    .filter((groupe) => groupe.destinations.length > 0)

  return (
    <PopoverRoot onOpenChange={() => setRecherche('')}>
      <PopoverTrigger
        className="cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:ring-2 data-[state=open]:ring-[#ec4899]"
        aria-label={`Changer de service (actuellement : ${nom})`}
        title={nom}
      >
        <span className="relative block">
          {pastille}
          {aVerifier && <PointAVerifier className="absolute -top-1 -right-1" />}
        </span>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={10}
        className="w-[300px] p-1.5"
      >
        {total >= 4 && (
          <label className="mb-1 h-[34px] px-2 flex items-center gap-2 rounded-md border border-border bg-input text-sm text-text-dark">
            <Search className="w-3.5 h-3.5 shrink-0 text-text-light" />
            <input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Changer de service…"
              aria-label="Rechercher un service"
              className="flex-1 min-w-0 bg-transparent outline-none"
            />
            {recherche && <ClearButton onClear={() => setRecherche('')} />}
          </label>
        )}
        {groupes.length === 0 && (
          <p className="px-2 py-3 text-sm text-text-light">Aucun service</p>
        )}
        {groupes.map((groupe) => (
          <div key={groupe.id} className="flex flex-col">
            <Surtitre className="flex items-center gap-2 px-2 pt-2 pb-1">
              <span className="truncate">{groupe.titre}</span>
              {user?.establishments.find((e) => e.id === groupe.id)?.origine ===
                'octroi' && (
                <span className="ml-auto px-1.5 py-px rounded bg-secondary-light text-[10px] normal-case tracking-normal text-secondary-dark">
                  Accès temporaire
                </span>
              )}
            </Surtitre>
            {groupe.destinations.map((destination) => {
              if (destination.kind !== 'service') {
                return null
              }
              const estCourant =
                courant?.scale === 'service' &&
                courant.serviceId === destination.service.id
              return (
                <PopoverClose asChild key={destination.service.id}>
                  <button
                    type="button"
                    onClick={() =>
                      void router.navigate({
                        to: ecranEquivalent(itemActif),
                        params: {
                          establishmentId: destination.establishment.id,
                          serviceId: destination.service.id,
                        },
                      })
                    }
                    aria-current={estCourant ? 'true' : undefined}
                    className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm outline-none cursor-pointer hover:bg-primary/10 focus-visible:bg-primary/10 ${
                      estCourant
                        ? 'bg-primary/10 font-semibold text-foreground'
                        : 'text-text-dark'
                    }`}
                  >
                    <Pastille
                      id={destination.service.id}
                      nom={destination.service.name}
                    />
                    <span className="truncate">{destination.service.name}</span>
                    {estCourant && (
                      <Check className="ml-auto w-4 h-4 shrink-0 text-primary" />
                    )}
                  </button>
                </PopoverClose>
              )
            })}
          </div>
        ))}
        {(administres.length > 0 || user?.isSuperAdmin) && <PopoverSeparator />}
        {administres.map((administre) => (
          <PopoverClose asChild key={administre.id}>
            <Link
              to="/e/$establishmentId/admin"
              params={{ establishmentId: administre.id }}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-text-dark outline-none hover:bg-primary/10 focus-visible:bg-primary/10"
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0 text-text-light" />
              <span className="truncate">
                {administres.length > 1
                  ? `Administration · ${administre.name}`
                  : "Administration de l'établissement"}
              </span>
              {aVerifier && administre.id === etablissementCourant && (
                <PointAVerifier className="ml-auto" />
              )}
            </Link>
          </PopoverClose>
        ))}
        {/* Absent, jamais grise, pour un compte sans le drapeau. */}
        {user?.isSuperAdmin && (
          <PopoverClose asChild>
            <Link
              to="/super-admin"
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-text-dark outline-none hover:bg-primary/10 focus-visible:bg-primary/10"
            >
              <Globe className="w-4 h-4 shrink-0 text-text-light" />
              Plateforme
            </Link>
          </PopoverClose>
        )}
      </PopoverContent>
    </PopoverRoot>
  )
}

// --- Sections ---------------------------------------------------------------------------------

const SECTION =
  'flex flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium leading-none outline-none focus-visible:ring-2 focus-visible:ring-ring'

const classeSection = (actif: boolean) =>
  `${SECTION} ${actif ? 'bg-primary/10 text-primary' : 'text-text-light hover:bg-muted hover:text-foreground'}`

// Le sommaire d'une section a menu, au survol de son icone (ou au clic droit).
export function SommaireFlottant({
  section,
  params,
  children,
}: {
  section: Section
  params: object
  children: ReactNode
}) {
  const [ouvert, setOuvert] = useState(false)
  const minuteur = useRef<number | undefined>(undefined)
  const ouvrir = () => {
    window.clearTimeout(minuteur.current)
    setOuvert(true)
  }
  const fermer = () => {
    window.clearTimeout(minuteur.current)
    minuteur.current = window.setTimeout(() => setOuvert(false), 150)
  }
  const { familles, temporaires } = famillesDe(section)
  return (
    <PopoverRoot open={ouvert} onOpenChange={setOuvert}>
      {/* `asChild` pose ces gestionnaires sur le lien de la section lui-meme. */}
      <PopoverAnchor
        asChild
        onMouseEnter={ouvrir}
        onMouseLeave={fermer}
        onContextMenu={(event) => {
          event.preventDefault()
          ouvrir()
        }}
      >
        {children}
      </PopoverAnchor>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={8}
        onMouseEnter={ouvrir}
        onMouseLeave={fermer}
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="w-64 p-2 max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <p className="px-2 pt-1 pb-1 text-sm font-bold text-foreground">
          {section.label}
        </p>
        {[...familles, { nom: null, items: temporaires }].map(
          (famille, index) =>
            famille.items.length > 0 && (
              <div key={famille.nom ?? `famille-${index}`}>
                {famille.nom && (
                  <Surtitre className="px-2 pt-2.5 pb-1">
                    {famille.nom}
                  </Surtitre>
                )}
                {famille.items.map((item) => (
                  <PopoverClose asChild key={cle(item)}>
                    <Link
                      to={item.to}
                      params={{ ...params, ...item.params }}
                      className={
                        famille.items === temporaires
                          ? 'mt-2 block rounded-md border border-yellow-300 bg-yellow-100 px-2 py-1.5 text-sm font-medium text-yellow-900 outline-none hover:bg-yellow-200 focus-visible:bg-yellow-200'
                          : 'block rounded-md px-2 py-1.5 text-sm text-text-dark outline-none hover:bg-muted focus-visible:bg-muted'
                      }
                      activeProps={{
                        className:
                          famille.items === temporaires
                            ? ''
                            : 'bg-muted font-medium',
                      }}
                    >
                      {item.label}
                    </Link>
                  </PopoverClose>
                ))}
              </div>
            ),
        )}
      </PopoverContent>
    </PopoverRoot>
  )
}

export function LienSection({
  section,
  actif,
  params,
  className = '',
}: {
  section: Section
  actif: boolean
  params: object
  className?: string
}) {
  const cible = section.groupe ? cibleDe(section) : section.items[0]
  if (!cible) {
    return null
  }
  const Icone = section.icon
  const lien = (
    <Link
      to={cible.to}
      params={{ ...params, ...cible.params }}
      // Sans `exact`, le Link s'estime actif par prefixe : `actif` en decide seul.
      activeOptions={{ exact: true }}
      aria-current={actif ? 'page' : undefined}
      className={`${classeSection(actif)} ${className}`}
    >
      <Icone aria-hidden="true" className="w-[22px] h-[22px]" />
      {section.label}
    </Link>
  )
  return section.groupe ? (
    <SommaireFlottant section={section} params={params}>
      {lien}
    </SommaireFlottant>
  ) : (
    lien
  )
}

// --- Compte -----------------------------------------------------------------------------------

export function MenuDuCompte() {
  const user = useAuthStore((state) => state.user)
  const router = useRouter()
  const { logoutMutation } = useLogout()
  const initialesCompte = (
    (user?.firstName?.trim()[0] ?? '') + (user?.lastName?.trim()[0] ?? '')
  ).toUpperCase()
  return (
    <PopoverRoot>
      <PopoverTrigger
        aria-label="Menu du compte"
        className="cursor-pointer w-10 h-10 rounded-full bg-primary/10 text-primary text-sm font-bold flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {initialesCompte || '?'}
      </PopoverTrigger>
      <PopoverContent side="right" align="end" sideOffset={10}>
        <div className="px-3 py-2">
          <p className="text-sm font-semibold text-foreground">
            {user?.firstName} {user?.lastName}
          </p>
          <p className="text-xs text-text-light">{user?.email}</p>
        </div>
        <PopoverSeparator />
        <PopoverMenuItem
          icon={<Settings className="w-4 h-4" />}
          onClick={() => router.navigate({ to: '/user/settings' })}
        >
          Paramètres
        </PopoverMenuItem>
        <PopoverMenuItem
          icon={<Bell className="w-4 h-4" />}
          onClick={() => router.navigate({ to: '/user/notifications' })}
        >
          Notifications
        </PopoverMenuItem>
        <PopoverSeparator />
        <PopoverMenuItem
          icon={<LogOut className="w-4 h-4" />}
          variant="destructive"
          onClick={() => logoutMutation()}
        >
          Déconnecter
        </PopoverMenuItem>
      </PopoverContent>
    </PopoverRoot>
  )
}

// --- Rail -------------------------------------------------------------------------------------

export function Rail() {
  const {
    courant,
    user,
    context,
    params,
    sections: lesSections,
    sectionActive,
    itemActif,
  } = useNavigation()
  useRetenirDernierePage(sectionActive, itemActif)

  // Le logo ramene a l'agenda : celui du service courant, sinon du dernier visite.
  const retour = courant?.scale === 'service' ? courant : serviceDeRetour(user)
  const logo = <LogoMark className="size-7 text-foreground" />
  const lien = (section: Section) => (
    <LienSection
      key={section.cle}
      section={section}
      actif={section === sectionActive}
      params={params}
      className="w-[60px] h-[60px]"
    />
  )

  return (
    <nav
      aria-label="Navigation"
      className="hidden md:flex w-rail shrink-0 flex-col items-center gap-1.5 py-3 bg-white border-r border-border"
    >
      <h2 className="mb-1">
        <span className="sr-only">etepea</span>
        {retour?.serviceId ? (
          <Link
            to="/e/$establishmentId/s/$serviceId/agenda"
            params={{
              establishmentId: retour.establishmentId,
              serviceId: retour.serviceId,
            }}
            title="Agenda"
            className="block p-1"
          >
            {logo}
          </Link>
        ) : (
          <span className="block p-1">{logo}</span>
        )}
      </h2>
      <div className="mb-2">
        <BadgeDuService />
      </div>
      {lesSections.filter((s) => !s.bas).map(lien)}
      {lesSections.some((s) => s.bas) && (
        <hr className="w-8 my-1 border-border" />
      )}
      {lesSections.filter((s) => s.bas).map(lien)}
      <div className="flex-1" />
      {user && (
        // Remonte a chaque changement de contexte : le client de requetes est remplace.
        <Inbox key={tenantKey(context)} vertical />
      )}
      <div className="mt-1">
        <MenuDuCompte />
      </div>
    </nav>
  )
}
