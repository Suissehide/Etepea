import { tenantApiUrl } from '../constants/config.constant.ts'
import { handleHttpError, messageDuServeur } from '../libs/httpErrorHandler.ts'
import type { SubThematic, SubThematicParams } from '../types/thematic.ts'
import { fetchWithAuth } from './fetchWithAuth.ts'

export const SubThematicApi = {
  getAll: async (archived = false): Promise<SubThematic[]> => {
    const response = await fetchWithAuth(
      `${tenantApiUrl()}/sub-thematics?archived=${archived}`,
    )
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        'Impossible de récupérer les sous-thématiques',
      )
    }
    return response.json()
  },

  // Sans `id` : création ; avec : modification (dont `archived`).
  save: async ({
    id,
    ...params
  }: SubThematicParams & { id?: string }): Promise<SubThematic> => {
    const response = await fetchWithAuth(
      `${tenantApiUrl()}/sub-thematics${id ? `/${id}` : ''}`,
      {
        method: id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      },
    )
    if (!response.ok) {
      const message = await messageDuServeur(response)
      handleHttpError(
        response,
        message ? { 409: { title: 'Nom déjà pris', message } } : {},
        "Impossible d'enregistrer la sous-thématique",
      )
    }
    return response.json()
  },
}
