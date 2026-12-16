import { useMatchRoute } from '@tanstack/react-router'
import {
  Activity,
  BriefcaseMedical,
  Building2,
  CalendarDays,
  ChartColumn,
  FileText,
  History,
  KeyRound,
  LayoutDashboard,
  type LucideIcon,
  ScrollText,
  SlidersHorizontal,
  UserCog,
  Users,
} from 'lucide-react'

import type { FileRouteTypes } from '@/routeTree.gen.ts'
import { type Permission, PLANNING_EDIT_KEYS } from '@/utils/permissions.ts'

// Navigation par echelle (2026-09-28). Voir
// docs/superpowers/specs/2026-09-28-navigation-par-echelle-design.md.
//
// Chaque ecran de section appartient a exactement une echelle : son URL, la permission qui le
// garde et l'onglet qui y mene disent la meme chose. La barre du haut n'affiche que les onglets
// de l'echelle COURANTE, lue sur la ROUTE (jamais sur le store : voir l'invariant de
// `root.layout.tsx`). Cette table est la seule description de la navigation ;
// `navigation.test.ts` verifie que chaque ecran de section de l'arbre y figure, ou figure dans
// `HORS_ONGLETS` avec sa raison — un ecran sans point d'entree ne peut plus passer inapercu.

export type Scale = 'service' | 'establishment' | 'platform'

export type RoutePath = FileRouteTypes['to']

export type NavItem = {
  label: string
  to: RoutePath
  // Absente : visible par tout membre de l'echelle. La plateforme n'en porte aucune : son
  // layout (`super-admin.tsx`) n'admet que le drapeau `isSuperAdmin`, qu'aucune permission de
  // la matrice ne represente.
  // Une liste : visible des qu'une des permissions est detenue.
  permission?: Permission | readonly Permission[]
  // Regroupement par nature du travail ; un groupe de `GROUPES_DU_RAIL` devient une section.
  group: string
  // Une ligne sous l'intitule, dans un menu deroulant : a quoi sert l'ecran.
  description?: string
  // L'onglet reste actif sur les ecrans d'objet qu'il ouvre (la fiche patient sous Patients).
  matchPrefix?: boolean
  // Ecrans d'objet ouverts depuis cet onglet quand un prefixe ne convient pas (celui de
  // `/super-admin` couvrirait aussi Comptes et Journaux).
  activeAlso?: readonly RoutePath[]
  // Entree deplie par la barre en une entree par jeu d'indicateurs actif du service, a son nom.
  parJeu?: boolean
  // Parametres propres a l'entree, en plus de ceux de l'echelle (le jeu d'une entree depliee).
  params?: { setId: string }
  // Entree affichee seulement si la fonctionnalite est activee pour le service.
  feature?: 'legacy-rdv'
  // Famille dans le menu Administration (titre discret au-dessus de ses ecrans). Absente : une
  // tache temporaire, rendue en encart sous les familles plutot que comme un reglage.
  rubrique?: Rubrique
  // Icone de la section du rail quand l'ecran en est une a lui seul (hors `GROUPES_DU_RAIL`).
  icon?: LucideIcon
  // Intitule sous l'icone du rail, quand il differe du titre de l'ecran.
  railLabel?: string
  // Section seule placee en bas du rail, apres le separateur.
  bas?: boolean
}

// Familles du menu Administration, dans l'ordre d'affichage (maquette 23b, 2026-11-27).
export const RUBRIQUES = [
  'Organisation',
  'Patients',
  'Courriers',
  'Espace patient',
  'Équipe',
] as const
export type Rubrique = (typeof RUBRIQUES)[number]

// Les ecrans d'administration ranges par famille, familles vides omises ; les entrees sans
// famille (temporaires) a part.
export function parRubrique(items: readonly NavItem[]) {
  const rubriques = RUBRIQUES.map((nom) => ({
    nom,
    items: items.filter((item) => item.rubrique === nom),
  })).filter((rubrique) => rubrique.items.length > 0)
  const temporaires = items.filter((item) => item.rubrique === undefined)
  return { rubriques, temporaires }
}

// Le sommaire d'une section a menu : les Reglages par famille, le Pilotage en Activite puis jeux.
export function famillesDe(section: Pick<Section, 'cle' | 'items'>) {
  if (section.cle === 'Administration') {
    const { rubriques, temporaires } = parRubrique(section.items)
    return { familles: rubriques as Famille[], temporaires }
  }
  const familles: Famille[] = [
    { nom: null, items: section.items.filter((item) => !item.parJeu) },
    {
      nom: "Jeux d'indicateurs",
      items: section.items.filter((item) => item.parJeu),
    },
  ].filter((famille) => famille.items.length > 0)
  return { familles, temporaires: [] as NavItem[] }
}

export type Famille = { nom: string | null; items: NavItem[] }

// Rail (maquette 26b, 2026-12-04) : un ecran est une section a lui seul, sauf les groupes
// ci-dessous, reunis en UNE section dont le panneau liste les ecrans. `bas` : apres un separateur.
export const GROUPES_DU_RAIL: Readonly<
  Record<string, { label: string; icon: LucideIcon; bas?: boolean }>
> = {
  Pilotage: { label: 'Pilotage', icon: ChartColumn },
  Administration: { label: 'Réglages', icon: SlidersHorizontal, bas: true },
}

export type Section = {
  cle: string
  label: string
  icon: LucideIcon
  items: NavItem[]
  bas: boolean
  // Groupe de `GROUPES_DU_RAIL` : panneau en sommaire, derniere page rouverte.
  groupe: boolean
}

// Les sections du rail, dans l'ordre de la table ; une section sans ecran autorise n'existe pas.
export function sections(items: readonly NavItem[]): Section[] {
  const resultat: Section[] = []
  for (const item of items) {
    const groupe = GROUPES_DU_RAIL[item.group]
    const existante = groupe && resultat.find((s) => s.cle === item.group)
    if (existante) {
      existante.items.push(item)
    } else if (groupe) {
      resultat.push({
        cle: item.group,
        label: groupe.label,
        icon: groupe.icon,
        items: [item],
        bas: groupe.bas ?? false,
        groupe: true,
      })
    } else {
      resultat.push({
        cle: item.to,
        label: item.railLabel ?? item.label,
        icon: item.icon ?? LayoutDashboard,
        items: [item],
        bas: item.bas ?? false,
        groupe: false,
      })
    }
  }
  return resultat
}

export const SCALE_ROOTS = {
  service: '/e/$establishmentId/s/$serviceId',
  establishment: '/e/$establishmentId/admin',
  platform: '/super-admin',
} as const satisfies Record<Scale, RoutePath>

export const NAVIGATION: Record<Scale, readonly NavItem[]> = {
  service: [
    {
      label: 'Agenda',
      icon: CalendarDays,
      to: '/e/$establishmentId/s/$serviceId/agenda',
      permission: 'agenda:read',
      group: 'Quotidien',
    },
    {
      label: 'Dashboard',
      icon: LayoutDashboard,
      to: '/e/$establishmentId/s/$serviceId/dashboard',
      permission: 'dashboard:read',
      group: 'Quotidien',
    },
    {
      label: 'Patients',
      icon: Users,
      to: '/e/$establishmentId/s/$serviceId/patient',
      permission: 'patients:read',
      group: 'Quotidien',
      matchPrefix: true,
    },
    {
      label: 'Suivi',
      icon: Activity,
      to: '/e/$establishmentId/s/$serviceId/suivi',
      permission: 'suivi:read',
      group: 'Quotidien',
    },
    // La MEME permission que le `beforeLoad` de chaque ecran.
    {
      label: 'Activité',
      to: '/e/$establishmentId/s/$serviceId/activite',
      permission: 'activity:read',
      group: 'Pilotage',
      description: 'Patients, sorties, absences et séances du service',
    },
    {
      label: 'Occupation des salles',
      to: '/e/$establishmentId/s/$serviceId/occupation-salles',
      permission: 'activity:read',
      group: 'Pilotage',
      description: 'Salles chargées, places libres',
    },
    {
      label: "Jeux d'indicateurs",
      to: '/e/$establishmentId/s/$serviceId/indicateurs/$setId',
      permission: 'stats:read',
      group: 'Pilotage',
      parJeu: true,
    },
    {
      label: 'Planning',
      to: '/e/$establishmentId/s/$serviceId/planning',
      permission: PLANNING_EDIT_KEYS,
      group: 'Administration',
      rubrique: 'Organisation',
      description: 'Semaines types et créneaux des parcours',
    },
    {
      label: 'Thématiques',
      to: '/e/$establishmentId/s/$serviceId/thematic',
      permission: 'thematics:write',
      group: 'Administration',
      rubrique: 'Organisation',
      description: 'Ateliers et soignants habilités',
    },
    // Propres a chaque service depuis le 2026-09-29 : un soignant est un metier du service, une
    // salle un lieu du service.
    {
      label: 'Soignants',
      to: '/e/$establishmentId/s/$serviceId/soignant',
      permission: 'soignants:write',
      group: 'Administration',
      rubrique: 'Organisation',
      description: 'Métiers du service',
    },
    {
      label: 'Salles',
      to: '/e/$establishmentId/s/$serviceId/location',
      permission: 'locations:write',
      group: 'Administration',
      rubrique: 'Organisation',
      description: 'Lieux des séances',
    },
    {
      label: 'Fiche patient',
      to: '/e/$establishmentId/s/$serviceId/fiche-patient',
      permission: 'patient-form:write',
      group: 'Administration',
      rubrique: 'Patients',
      description: 'Onglets et champs de la fiche',
    },
    {
      label: 'Diagnostics éducatifs',
      to: '/e/$establishmentId/s/$serviceId/diagnostic-template',
      permission: 'diagnostic-templates:write',
      group: 'Administration',
      rubrique: 'Patients',
      description: 'Modèles de bilan',
    },
    // Ce qu'on écrit, et à qui (maquette 51a).
    {
      label: 'Modèles',
      to: '/e/$establishmentId/s/$serviceId/courriers',
      permission: 'diagnostic-templates:write',
      group: 'Administration',
      rubrique: 'Courriers',
      description: 'Inclusion, bilan, fin de programme',
    },
    {
      label: 'Correspondants',
      to: '/e/$establishmentId/s/$serviceId/correspondants',
      // Gérer le carnet relève des réglages ; tout soignant peut y ajouter depuis un dossier.
      permission: 'diagnostic-templates:write',
      group: 'Administration',
      rubrique: 'Courriers',
      description: 'Médecins et professionnels',
    },
    {
      label: 'Réglages de l’espace',
      to: '/e/$establishmentId/s/$serviceId/espace-patient',
      permission: 'patient-portal:manage',
      group: 'Administration',
      rubrique: 'Espace patient',
      description: 'Apparence, contact, absences',
    },
    {
      label: 'Compétences',
      to: '/e/$establishmentId/s/$serviceId/competences',
      permission: 'diagnostic-templates:write',
      group: 'Administration',
      rubrique: 'Espace patient',
      description: 'Référentiel du programme',
    },
    {
      label: 'Document patient',
      to: '/e/$establishmentId/s/$serviceId/pdf-patient',
      permission: 'pdf-design:write',
      group: 'Administration',
      rubrique: 'Patients',
      description: 'Programme remis au patient',
    },
    {
      label: 'Indicateurs',
      to: '/e/$establishmentId/s/$serviceId/indicateurs',
      permission: 'stats:write',
      group: 'Administration',
      rubrique: 'Patients',
      description: "Jeux d'indicateurs et réglages de l'Activité",
    },
    {
      label: 'Membres',
      to: '/e/$establishmentId/s/$serviceId/members',
      // La MEME permission que le `beforeLoad` de l'ecran : un onglet garde autrement
      // mene a une redirection, et l'ecart ne se verrait qu'au clic.
      permission: 'service-members:manage',
      group: 'Administration',
      rubrique: 'Équipe',
      description: 'Inviter, changer un rôle, retirer',
    },
    {
      label: 'Rôles',
      to: '/e/$establishmentId/s/$serviceId/roles',
      permission: 'roles:manage',
      group: 'Administration',
      rubrique: 'Équipe',
      description: 'Droits de chaque rôle',
    },
    {
      label: "Journal d'activité",
      to: '/e/$establishmentId/s/$serviceId/activity-log',
      permission: 'service-journal:read',
      group: 'Administration',
      rubrique: 'Équipe',
      description: 'Qui a fait quoi, et quand',
    },
    {
      label: 'Infos du service',
      to: '/e/$establishmentId/s/$serviceId/infos-du-service',
      permission: 'service-members:manage',
      group: 'Administration',
      rubrique: 'Équipe',
      description: "Encart affiché à toute l'équipe",
    },
    {
      label: "RDV de l'ancienne app",
      to: '/e/$establishmentId/s/$serviceId/rdv-ancienne-app',
      permission: 'appointment:create',
      group: 'Administration',
      description: "Rendez-vous créés dans l'ancienne app, à reporter",
      feature: 'legacy-rdv',
    },
  ],
  establishment: [
    {
      label: 'Résumé',
      icon: LayoutDashboard,
      to: '/e/$establishmentId/admin',
      group: 'Accès',
    },
    {
      label: 'Services',
      icon: Building2,
      to: '/e/$establishmentId/admin/services',
      permission: 'services:manage',
      group: 'Accès',
    },
    {
      label: 'Membres',
      icon: Users,
      to: '/e/$establishmentId/admin/members',
      permission: 'members:manage',
      group: 'Accès',
    },
    {
      label: 'Accès temporaires',
      railLabel: 'Accès',
      icon: KeyRound,
      to: '/e/$establishmentId/admin/grants',
      permission: 'members:manage',
      group: 'Accès',
    },
    {
      label: "Journal d'activité",
      railLabel: 'Journal',
      icon: History,
      to: '/e/$establishmentId/admin/activity-log',
      permission: 'activity-log:read',
      group: 'Traçabilité',
    },
    {
      label: "Réglages de l'établissement",
      railLabel: 'Réglages',
      icon: SlidersHorizontal,
      to: '/e/$establishmentId/admin/settings',
      permission: 'establishment:rename',
      group: 'Réglages',
      bas: true,
    },
  ],
  platform: [
    {
      label: 'Établissements',
      railLabel: 'Établ.',
      icon: Building2,
      to: '/super-admin',
      group: '',
      activeAlso: ['/super-admin/$establishmentId'],
    },
    { label: 'Comptes', to: '/super-admin/users', group: '', icon: UserCog },
    {
      label: 'Journaux',
      to: '/super-admin/access-log',
      group: '',
      icon: ScrollText,
    },
    {
      label: 'Documents patient',
      railLabel: 'Documents',
      to: '/super-admin/pdf-presets',
      group: '',
      icon: FileText,
    },
    {
      label: 'Diagnostics éducatifs',
      railLabel: 'Diagnostics',
      to: '/super-admin/diagnostic-presets',
      group: '',
      icon: BriefcaseMedical,
    },
  ],
}

// Ecrans d'OBJET, volontairement sans onglet : on les ouvre depuis un autre ecran. Chaque
// entree dit d'ou. Ajouter un ecran de section ici plutot que dans `NAVIGATION` le rendrait
// introuvable : c'est exactement ce que cette liste doit rester incapable de cacher.
export const HORS_ONGLETS: Readonly<Partial<Record<RoutePath, string>>> = {
  '/e/$establishmentId/s/$serviceId/patient/$patientID':
    'fiche patient, depuis la liste Patients',
  '/e/$establishmentId/s/$serviceId/patient/$patientID/acces':
    'Consultations du dossier, bouton de la fiche patient',
  '/super-admin/$establishmentId':
    "fiche d'établissement, depuis la liste Établissements",
  '/e/$establishmentId/s/$serviceId/indicateurs-ars':
    'ancienne adresse de la grille ARS, redirige vers son jeu',
  '/e/$establishmentId/s/$serviceId/pdf-patient/$designId':
    "éditeur d'un design, depuis la liste Document patient",
  '/super-admin/pdf-presets/$presetId':
    "éditeur d'un modèle livré, depuis la liste Documents patient",
  '/super-admin/diagnostic-presets/$presetId':
    "éditeur d'un modèle de diagnostic, depuis la liste Diagnostics éducatifs",
}

export type CurrentScale =
  | { scale: 'service'; establishmentId: string; serviceId: string }
  | { scale: 'establishment'; establishmentId: string }
  | { scale: 'platform' }

// L'echelle de la route courante, avec ses parametres. `null` hors des trois arbres
// (`/user/settings`, `/choose-context`…) : aucune barre d'onglets, meme si le store porte encore
// le dernier service visite.
export const useCurrentScale = (): CurrentScale | null => {
  const matchRoute = useMatchRoute()
  const service = matchRoute({ to: SCALE_ROOTS.service, fuzzy: true })
  if (service) {
    return {
      scale: 'service',
      establishmentId: service.establishmentId,
      serviceId: service.serviceId,
    }
  }
  const establishment = matchRoute({
    to: SCALE_ROOTS.establishment,
    fuzzy: true,
  })
  if (establishment) {
    return {
      scale: 'establishment',
      establishmentId: establishment.establishmentId,
    }
  }
  if (matchRoute({ to: SCALE_ROOTS.platform, fuzzy: true })) {
    return { scale: 'platform' }
  }
  return null
}
