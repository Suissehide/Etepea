import type { TenantContext, User } from '@/types/auth.ts'
import { parsePermissions } from './permissions.ts'

// Le dernier contexte visité est retenu par utilisateur : sur un poste
// partagé, le favori de l'un ne doit pas être proposé à l'autre.
export const LAST_CONTEXT_KEY = (userId: string) =>
  `medisync/last-context/${userId}`

type Params = { establishmentId?: string; serviceId?: string }

// Appelé par les gardes de route avant tout rendu : un `user` mal formé (état persisté ancien) ne doit pas lever.
const establishmentsOf = (user: User | null): User['establishments'] =>
  user && Array.isArray(user.establishments) ? user.establishments : []

const servicesOf = (establishment: User['establishments'][number]) =>
  Array.isArray(establishment.services) ? establishment.services : []

const establishmentOf = (user: User | null, establishmentId?: string) =>
  establishmentId
    ? establishmentsOf(user).find((e) => e.id === establishmentId)
    : undefined

// Un couple accessible : un service de l'arbre des appartenances, avec son
// établissement. Dérivation commune au sélecteur d'échelle (`ScaleSelector`)
// et à la page de choix (`/choose-context`) — les mêmes gardes que le reste
// de ce module (`establishmentsOf`/`servicesOf`) la protègent contre un
// `user` de forme inattendue.
export type AccessibleCouple = {
  establishment: User['establishments'][number]
  service: User['establishments'][number]['services'][number]
}

export const accessibleCouples = (user: User | null): AccessibleCouple[] =>
  establishmentsOf(user).flatMap((establishment) =>
    servicesOf(establishment).map((service) => ({ establishment, service })),
  )

// Un couple de l'URL n'est accepté que s'il figure dans les appartenances.
// Le back refuserait de toute façon par un 404 ; refuser ici évite d'envoyer
// la requête et permet de rediriger vers le choix de contexte.
export const resolveTenantContext = (
  user: User | null,
  params: Params,
): TenantContext | null => {
  const establishment = establishmentOf(user, params.establishmentId)
  if (!establishment || !params.serviceId) {
    return null
  }
  const service = servicesOf(establishment).find(
    (s) => s.id === params.serviceId,
  )
  if (!service) {
    return null
  }
  return {
    establishmentId: establishment.id,
    serviceId: service.id,
    establishmentRole: establishment.role,
    servicePermissions: parsePermissions(service.permissions),
    // Porté par l'affectation de service depuis le 2026-09-29 (soignants propres à chaque service).
    soignantId: service.soignantId ?? null,
    serviceName: service.name,
  }
}

// Contexte des écrans d'administration : un établissement, aucun service, et
// le rôle ADMIN exigé — un simple membre n'a rien à y faire.
export const resolveEstablishmentContext = (
  user: User | null,
  params: Pick<Params, 'establishmentId'>,
): TenantContext | null => {
  const establishment = establishmentOf(user, params.establishmentId)
  if (establishment?.role !== 'ADMIN') {
    return null
  }
  return {
    establishmentId: establishment.id,
    serviceId: null,
    establishmentRole: establishment.role,
    servicePermissions: null,
    // Aucun service, donc aucun soignant : ils sont propres à chaque service.
    soignantId: null,
  }
}

// Extrait le couple ou l'établissement d'une route de tenant, `null` sinon.
const tenantRouteParams = (pathname: string): Params | null => {
  const withService = /^\/e\/([^/]+)\/s\/([^/]+)(?:\/|$)/.exec(pathname)
  if (withService) {
    return { establishmentId: withService[1], serviceId: withService[2] }
  }
  const withoutService = /^\/e\/([^/]+)\/admin(?:\/|$)/.exec(pathname)
  if (withoutService) {
    return { establishmentId: withoutService[1] }
  }
  return null
}

// Revérifie le couple visé par l'URL en échec contre l'arbre rechargé : absent, l'arbre était périmé ;
// présent, le 404 était légitime. Mêmes fonctions que les gardes de route, pour ne pas diverger.
export const isTenantRouteStale = (
  user: User | null,
  pathname: string,
): boolean => {
  const params = tenantRouteParams(pathname)
  if (!params) {
    return false
  }
  if (params.serviceId) {
    return resolveTenantContext(user, params) === null
  }
  return resolveEstablishmentContext(user, params) === null
}

const readLastContext = (userId: string): Params | null => {
  try {
    const raw = localStorage.getItem(LAST_CONTEXT_KEY(userId))
    return raw ? (JSON.parse(raw) as Params) : null
  } catch {
    // Stockage indisponible ou contenu illisible : on retombe sur le premier
    // couple, jamais sur une exception.
    return null
  }
}

export const rememberContext = (
  userId: string,
  context: TenantContext,
): void => {
  if (context.serviceId === null) {
    return
  }
  try {
    localStorage.setItem(
      LAST_CONTEXT_KEY(userId),
      JSON.stringify({
        establishmentId: context.establishmentId,
        serviceId: context.serviceId,
      }),
    )
  } catch {
    // Rien à faire : le confort de retrouver son service ne vaut pas une
    // exception au chargement.
  }
}

export const forgetContext = (userId: string): void => {
  try {
    localStorage.removeItem(LAST_CONTEXT_KEY(userId))
  } catch {
    // idem
  }
}

// Établissements administrés, validés par `resolveEstablishmentContext`. L'administration est un accès
// réel : seule l'absence totale d'accès mérite l'écran d'attente.
export const administeredEstablishments = (
  user: User | null,
): User['establishments'] =>
  establishmentsOf(user).filter(
    (establishment) =>
      resolveEstablishmentContext(user, {
        establishmentId: establishment.id,
      }) !== null,
  )

// Dans l'ordre : le dernier visité s'il est toujours valide, sinon le premier
// couple de l'arbre, sinon rien — et la personne tombe sur /pending.
export const defaultTenantContext = (
  user: User | null,
): TenantContext | null => {
  if (!user) {
    return null
  }
  const last = readLastContext(user.id)
  if (last) {
    const remembered = resolveTenantContext(user, last)
    if (remembered) {
      return remembered
    }
  }
  for (const establishment of establishmentsOf(user)) {
    const service = servicesOf(establishment)[0]
    if (service) {
      return resolveTenantContext(user, {
        establishmentId: establishment.id,
        serviceId: service.id,
      })
    }
  }
  return null
}

// Le service vers lequel revenir depuis l'administration ou la plateforme (segment service du
// fil d'Ariane) : le dernier visite, s'il est dans l'etablissement demande ; sinon le premier
// service de cet etablissement. Sans etablissement demande, le dernier visite ou le premier
// couple, comme l'index.
export const serviceDeRetour = (
  user: User | null,
  establishmentId?: string,
): TenantContext | null => {
  const dernier = defaultTenantContext(user)
  if (!establishmentId || dernier?.establishmentId === establishmentId) {
    return dernier
  }
  const establishment = establishmentOf(user, establishmentId)
  const service = establishment ? servicesOf(establishment)[0] : undefined
  return service
    ? resolveTenantContext(user, { establishmentId, serviceId: service.id })
    : null
}

// Navigation par echelle (2026-09-28) : toutes les destinations d'un compte, dans l'ordre ou le
// selecteur d'echelle et `/choose-context` les presentent — pour chaque etablissement, ses
// services puis son administration si le compte l'administre ; la plateforme en dernier, pour
// un super-admin. Une seule derivation pour les deux ecrans : c'est ce qui les empeche de
// diverger (le selecteur ne connaissait jusqu'ici que les couples de service).
export type Destination =
  | {
      kind: 'service'
      establishment: User['establishments'][number]
      service: AccessibleCouple['service']
    }
  | { kind: 'admin'; establishment: User['establishments'][number] }
  | { kind: 'platform' }

export const accessibleDestinations = (user: User | null): Destination[] => {
  const administered = new Set(
    administeredEstablishments(user).map((e) => e.id),
  )
  const destinations: Destination[] = establishmentsOf(user).flatMap(
    (establishment) => [
      ...servicesOf(establishment).map((service) => ({
        kind: 'service' as const,
        establishment,
        service,
      })),
      ...(administered.has(establishment.id)
        ? [{ kind: 'admin' as const, establishment }]
        : []),
    ],
  )
  if (user?.isSuperAdmin === true) {
    destinations.push({ kind: 'platform' })
  }
  return destinations
}
