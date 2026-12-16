export const ME_KEY = ['me']

export const BASE = `${import.meta.env.VITE_API_BASE_URL ?? ''}/patient`

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export type ServiceInfo = {
  id: string
  name: string
  phone: string | null
  hours: string | null
  absenceDelayHours: number
  // Réglages › Espace patient : clé de couleur (null : bleu Etepea) et image du logo.
  color: string | null
  logoId: string | null
}

export type ScopeProche = 'agenda' | 'documents' | 'absence'

export type Proche = {
  id: string
  name: string
  relation: string | null
  email: string
  scopes: ScopeProche[]
  createdAt: string
  lastLoginAt: string | null
  invitationPending: boolean
}

export type Me = {
  // Connecté comme proche du patient (MDS-91) : son nom et ce qu'il peut voir.
  proche: { name: string; scopes: ScopeProche[] } | null
  firstName: string
  lastName: string
  email: string
  termsAcceptedAt: string | null
  termsVersion: string | null
  establishmentName: string
  services: ServiceInfo[]
}

export type LoginStart = {
  maskedEmail: string
  establishmentName: string
  service: ServiceInfo | null
}

export type Seance = {
  id: string
  serviceId: string
  startDate: string
  endDate: string
  type: string | null
  title: string
  location: string | null
  isIndividual: boolean
  absenceAnnouncedAt: string | null
  canAnnounceAbsence: boolean
}

export type Parcours = {
  serviceId: string
  serviceName: string
  seances: {
    title: string
    startDate: string
    etat: 'faite' | 'a_venir' | 'manquee' | 'passee'
  }[]
  objectifs: { texte: string; statut: string; echeance: string | null }[]
}

export type PatientDocument = {
  id: string
  serviceId: string
  title: string
  fileName: string
  mimeType: string
  sharedAt: string
  readAt: string | null
}

const send = (path: string, init?: RequestInit) =>
  fetch(`${BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  }).catch(() => {
    throw new ApiError(
      0,
      'Connexion impossible pour le moment. Vérifiez votre accès à internet puis réessayez.',
    )
  })

let refreshing: Promise<boolean> | null = null
const refresh = () => {
  refreshing ??= send('/auth/refresh', { method: 'POST' })
    .then((r) => r.ok)
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

export async function request(path: string, init?: RequestInit) {
  let res = await send(path, init)
  if (res.status === 401 && !path.startsWith('/auth/') && (await refresh())) {
    res = await send(path, init)
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(res.status, body?.message ?? res.statusText)
  }
  return res
}

export const json = async <T>(path: string, init?: RequestInit) => {
  const res = await request(path, init)
  return (res.status === 204 ? null : await res.json()) as T
}

export const post = <T>(path: string, body?: unknown) =>
  json<T>(path, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  })

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: { inline?: boolean }
  }
}
