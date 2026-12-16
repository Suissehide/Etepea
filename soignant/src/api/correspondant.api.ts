import { tenantApiUrl } from '../constants/config.constant.ts'
import { handleHttpError } from '../libs/httpErrorHandler.ts'
import type {
  Correspondant,
  CorrespondantDuDossier,
  EcritureCorrespondant,
  PatientDuCorrespondant,
} from '../types/correspondant.ts'
import { fetchWithAuth } from './fetchWithAuth.ts'

const appel = async <T>(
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
  return res.status === 204 ? (undefined as T) : res.json()
}

const duDossier = (patientID: string) =>
  `${tenantApiUrl()}/patient/${patientID}/correspondent`

export const CorrespondantApi = {
  liste: (archived = false) =>
    appel<Correspondant[]>(
      `${tenantApiUrl()}/correspondent?archived=${archived}`,
      { method: 'GET' },
      'Impossible de récupérer les correspondants',
    ),
  creer: (body: EcritureCorrespondant) =>
    appel<Correspondant>(
      `${tenantApiUrl()}/correspondent`,
      { method: 'POST', body: JSON.stringify(body) },
      "Impossible d'enregistrer le correspondant",
    ),
  modifier: ({ id, ...body }: EcritureCorrespondant & { id: string }) =>
    appel<Correspondant>(
      `${tenantApiUrl()}/correspondent/${id}`,
      { method: 'PATCH', body: JSON.stringify(body) },
      "Impossible d'enregistrer le correspondant",
    ),
  patients: (id: string) =>
    appel<PatientDuCorrespondant[]>(
      `${tenantApiUrl()}/correspondent/${id}/patients`,
      { method: 'GET' },
      'Impossible de récupérer les dossiers du correspondant',
    ),
  duDossier: (patientID: string) =>
    appel<CorrespondantDuDossier[]>(
      duDossier(patientID),
      { method: 'GET' },
      'Impossible de récupérer les correspondants du dossier',
    ),
  lier: ({
    patientID,
    ...body
  }: {
    patientID: string
    correspondentId: string
    role?: string | null
    isTreatingPhysician?: boolean
  }) =>
    appel<CorrespondantDuDossier>(
      duDossier(patientID),
      { method: 'POST', body: JSON.stringify(body) },
      "Impossible d'ajouter le correspondant au dossier",
    ),
  modifierLien: ({
    patientID,
    id,
    ...body
  }: {
    patientID: string
    id: string
    role?: string | null
    isTreatingPhysician?: boolean
  }) =>
    appel<CorrespondantDuDossier>(
      `${duDossier(patientID)}/${id}`,
      { method: 'PATCH', body: JSON.stringify(body) },
      "Impossible d'enregistrer le correspondant du dossier",
    ),
  delier: ({ patientID, id }: { patientID: string; id: string }) =>
    appel<void>(
      `${duDossier(patientID)}/${id}`,
      { method: 'DELETE' },
      'Impossible de retirer le correspondant du dossier',
    ),
}
