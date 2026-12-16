import { tenantApiUrl } from '../constants/config.constant.ts'
import { handleHttpError } from '../libs/httpErrorHandler.ts'
import type { LetterTemplate, PatientDocument } from '../types/courrier.ts'
import { fetchWithAuth } from './fetchWithAuth.ts'

type EcritureModele = Partial<
  Pick<LetterTemplate, 'name' | 'description' | 'body' | 'displayOrder'>
> & { archived?: boolean }

const json = async <T>(
  url: string,
  init: RequestInit,
  erreur: string,
): Promise<T> => {
  const res = await fetchWithAuth(url, {
    ...init,
    headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
  })
  if (!res.ok) {
    handleHttpError(res, {}, erreur)
  }
  return res.json()
}

export const CourrierApi = {
  templates: (archived = false) =>
    json<LetterTemplate[]>(
      `${tenantApiUrl()}/letter-template?archived=${archived}`,
      { method: 'GET' },
      'Impossible de récupérer les courriers types',
    ),
  createTemplate: (body: EcritureModele) =>
    json<LetterTemplate>(
      `${tenantApiUrl()}/letter-template`,
      { method: 'POST', body: JSON.stringify(body) },
      "Impossible d'enregistrer le courrier type",
    ),
  updateTemplate: ({ id, ...body }: EcritureModele & { id: string }) =>
    json<LetterTemplate>(
      `${tenantApiUrl()}/letter-template/${id}`,
      { method: 'PATCH', body: JSON.stringify(body) },
      "Impossible d'enregistrer le courrier type",
    ),
  documents: (patientID: string) =>
    json<PatientDocument[]>(
      `${tenantApiUrl()}/patient/${patientID}/letter`,
      { method: 'GET' },
      'Impossible de récupérer les documents du patient',
    ),
  createDocument: ({
    patientID,
    ...body
  }: Pick<PatientDocument, 'title' | 'recipient' | 'recipients' | 'content'> & {
    patientID: string
  }) =>
    json<PatientDocument>(
      `${tenantApiUrl()}/patient/${patientID}/letter`,
      { method: 'POST', body: JSON.stringify(body) },
      "Impossible d'enregistrer le courrier",
    ),
}
