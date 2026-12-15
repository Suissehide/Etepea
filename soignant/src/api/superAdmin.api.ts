import { apiUrl } from '../constants/config.constant.ts'
import { handleHttpError } from '../libs/httpErrorHandler.ts'
import type {
  AccountSearchResult,
  CreateEstablishmentInput,
  CreateEstablishmentResult,
  CreateGrantInput,
  EstablishmentActivityLogResponse,
  EstablishmentDetail,
  EstablishmentListItem,
  ReissueAccessLinkResult,
  SuperAdminGrant,
} from '../types/superAdmin.ts'
import { fetchWithAuth } from './fetchWithAuth.ts'

// Le super-admin est hors de tout tenant (front/CLAUDE.md, § « Le contexte
// est implicite ») : ces routes ne vivent ni sous un établissement ni sous
// un service, donc ni `tenantApiUrl()` ni `establishmentApiUrl()` (qui
// exigent un contexte posé par un layout de tenant, et lèveraient ici) ne
// s'appliquent — un préfixe fixe, comme n'importe quelle autre route hors
// tenant (`/me`, `/auth`).
const SUPER_ADMIN_URL = () => `${apiUrl}/super-admin`

export const SuperAdminApi = {
  listEstablishments: async (): Promise<EstablishmentListItem[]> => {
    const response = await fetchWithAuth(
      `${SUPER_ADMIN_URL()}/establishments`,
      { method: 'GET' },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        'Impossible de récupérer les établissements',
      )
    }
    return response.json()
  },

  // L'identifiant reçu ici est une DONNÉE du chemin (`GET
  // /super-admin/establishments/:id`), pas un tenant implicite — voir
  // l'exception déclarée dans conventions-tenant-api-queries.test.ts et le
  // commentaire de tête de ce fichier.
  getEstablishment: async (
    establishmentId: string,
  ): Promise<EstablishmentDetail> => {
    const response = await fetchWithAuth(
      `${SUPER_ADMIN_URL()}/establishments/${establishmentId}`,
      { method: 'GET' },
    )
    if (!response.ok) {
      handleHttpError(response, {}, "Impossible de récupérer l'établissement")
    }
    return response.json()
  },

  // Le journal d'activité de l'établissement, paginé (2026-10-01). Il
  // arrivait DANS `getEstablishment`, borné à 100 lignes et sans rien pour
  // aller au-delà ni même pour savoir qu'il y avait un au-delà. Même remarque
  // que ci-dessus sur `establishmentId` : une DONNÉE du chemin, pas un tenant
  // implicite.
  getEstablishmentActivityLog: async ({
    establishmentId,
    page,
    pageSize,
  }: {
    establishmentId: string
    page?: number
    pageSize?: number
  }): Promise<EstablishmentActivityLogResponse> => {
    const query = new URLSearchParams()
    if (page) {
      query.set('page', String(page))
    }
    if (pageSize) {
      query.set('pageSize', String(pageSize))
    }
    const response = await fetchWithAuth(
      `${SUPER_ADMIN_URL()}/establishments/${establishmentId}/activity-log?${query}`,
      { method: 'GET' },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        "Impossible de récupérer le journal de l'établissement",
      )
    }
    return response.json()
  },

  // Appelé par `createEstablishmentForm.tsx`, qui porte la garde requise : le
  // jeton `accessLink.token` ne quitte jamais l'écran — cinq canaux, comme
  // `createMemberAccount`.
  createEstablishment: async (
    input: CreateEstablishmentInput,
  ): Promise<CreateEstablishmentResult> => {
    const response = await fetchWithAuth(
      `${SUPER_ADMIN_URL()}/establishments`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      },
    )
    if (!response.ok) {
      handleHttpError(response, {}, "Impossible de créer l'établissement")
    }
    return response.json()
  },

  renameEstablishment: async ({
    id,
    name,
  }: {
    id: string
    name: string
  }): Promise<void> => {
    const response = await fetchWithAuth(
      `${SUPER_ADMIN_URL()}/establishments/${id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      },
    )
    if (!response.ok) {
      handleHttpError(response, {}, "Impossible de renommer l'établissement")
    }
  },

  setEstablishmentDeactivated: async ({
    id,
    deactivated,
  }: {
    id: string
    deactivated: boolean
  }): Promise<void> => {
    const response = await fetchWithAuth(
      `${SUPER_ADMIN_URL()}/establishments/${id}/deactivated`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deactivated }),
      },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        "Impossible de changer le statut de l'établissement",
      )
    }
  },

  setPrincipalAdmin: async ({
    id,
    userId,
  }: {
    id: string
    userId: string
  }): Promise<void> => {
    const response = await fetchWithAuth(
      `${SUPER_ADMIN_URL()}/establishments/${id}/principal-admin`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        "Impossible de désigner l'administrateur principal",
      )
    }
  },

  searchAccount: async (email: string): Promise<AccountSearchResult> => {
    const response = await fetchWithAuth(
      `${SUPER_ADMIN_URL()}/users?email=${encodeURIComponent(email)}`,
      { method: 'GET' },
    )
    if (!response.ok) {
      handleHttpError(response, {}, 'Impossible de trouver ce compte')
    }
    return response.json()
  },

  // LA SOUPAPE (back/CLAUDE.md) : réémet un lien d'accès pour
  // n'importe quel compte de la plateforme. Le jeton rendu ne doit jamais
  // être journalisé ici — cette fonction se contente de le renvoyer à son
  // appelant, qui l'affiche et rien de plus (voir `users.tsx`).
  reissueAccessLink: async (
    userId: string,
  ): Promise<ReissueAccessLinkResult> => {
    const response = await fetchWithAuth(
      `${SUPER_ADMIN_URL()}/users/${userId}/access-link`,
      { method: 'POST' },
    )
    if (!response.ok) {
      handleHttpError(response, {}, 'Impossible de réémettre le lien')
    }
    return response.json()
  },

  deleteUser: async (userId: string): Promise<void> => {
    const response = await fetchWithAuth(
      `${SUPER_ADMIN_URL()}/users/${userId}`,
      {
        method: 'DELETE',
      },
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {
          409: {
            title: 'Suppression impossible',
            message: 'Un compte super-admin ne peut pas être supprimé.',
          },
        },
        'Impossible de supprimer le compte',
      )
    }
  },

  createGrant: async (input: CreateGrantInput): Promise<SuperAdminGrant> => {
    const response = await fetchWithAuth(`${SUPER_ADMIN_URL()}/grants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    if (!response.ok) {
      handleHttpError(response, {}, "Impossible de créer l'octroi")
    }
    return response.json()
  },

  revokeGrant: async (id: string): Promise<void> => {
    const response = await fetchWithAuth(`${SUPER_ADMIN_URL()}/grants/${id}`, {
      method: 'DELETE',
    })
    if (!response.ok) {
      handleHttpError(response, {}, "Impossible de révoquer l'octroi")
    }
  },
}
