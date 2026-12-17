import { tenantApiUrl } from '@/constants/config.constant.ts'
import { handleHttpError } from '@/libs/httpErrorHandler.ts'
import { fetchWithAuth } from './fetchWithAuth.ts'

export type TailleTitre = 'small' | 'medium' | 'large'
export type StyleTitre = 'bold' | 'italic' | 'normal'

export type ServiceInfo = {
  infoEnabled: boolean
  infoTitle: string | null
  infoTitleColor: string | null
  infoTitleSize: TailleTitre
  infoTitleStyle: StyleTitre
  infoText: string | null
}

export const ServiceInfoApi = {
  get: async (): Promise<ServiceInfo> => {
    const response = await fetchWithAuth(`${tenantApiUrl()}/service-info`)
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        'Impossible de charger les infos du service',
      )
    }
    return await response.json()
  },

  update: async (body: ServiceInfo): Promise<ServiceInfo> => {
    const response = await fetchWithAuth(`${tenantApiUrl()}/service-info`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok) {
      handleHttpError(
        response,
        {},
        "Impossible d'enregistrer les infos du service",
      )
    }
    return await response.json()
  },
}
