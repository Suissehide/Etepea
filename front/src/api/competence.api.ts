import { tenantApiUrl } from '../constants/config.constant.ts'
import { handleHttpError } from '../libs/httpErrorHandler.ts'
import type { Competence } from '../types/education.ts'
import { fetchWithAuth } from './fetchWithAuth.ts'

type Ecriture = Partial<
  Pick<Competence, 'label' | 'dimension' | 'thematicIds' | 'displayOrder'>
> & { archived?: boolean }

const envoyer = async (
  url: string,
  method: 'POST' | 'PATCH',
  body: Ecriture,
): Promise<Competence> => {
  const res = await fetchWithAuth(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    handleHttpError(res, {}, "Impossible d'enregistrer la compétence")
  }
  return res.json()
}

export const CompetenceApi = {
  getAll: async (archived = false): Promise<Competence[]> => {
    const res = await fetchWithAuth(
      `${tenantApiUrl()}/competence?archived=${archived}`,
      { method: 'GET' },
    )
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de récupérer les compétences')
    }
    return res.json()
  },
  create: (body: Ecriture) =>
    envoyer(`${tenantApiUrl()}/competence`, 'POST', body),
  update: ({ id, ...body }: Ecriture & { id: string }) =>
    envoyer(`${tenantApiUrl()}/competence/${id}`, 'PATCH', body),
}
