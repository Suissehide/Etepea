import { tenantApiUrl } from '@/constants/config.constant.ts'
import { ApiError, messageDuServeur } from '@/libs/httpErrorHandler.ts'
import { fetchWithAuth } from './fetchWithAuth.ts'

export type PortalDocument = {
  id: string
  title: string
  fileName: string
  mimeType: string
  sharedAt: string
  readAt: string | null
  // Auteur du partage (côté soignant seulement).
  sharedByName?: string | null
}

export type PortalStatus = {
  account: {
    email: string
    createdAt: string
    revokedAt: string | null
    lastLoginAt: string | null
    termsAcceptedAt: string | null
    termsVersion: string | null
    invitationPending: boolean
    // Rappels choisis par le patient (MDS-84) et appareils joignables par notification.
    reminderPush: boolean
    reminderEmail: boolean
    pushDevices: number
  } | null
  logs: {
    id: string
    // Nom du proche auteur de l'action (MDS-91), null pour le patient.
    by: string | null
    action: string
    detail: string | null
    createdAt: string
  }[]
  // Proches invités par le patient depuis son espace, accès en cours.
  caregivers: {
    id: string
    name: string
    relation: string | null
    email: string
    scopes: string[]
    lastLoginAt: string | null
  }[]
  documents: PortalDocument[]
  patientEmail: string | null
}

export type PortalSettingsInput = {
  phone: string | null
  hours: string | null
  absenceDelayHours: number
  // Clé de @etepea/ui/couleursEspacePatient (null : bleu Etepea), image du service.
  color: string | null
  logoId: string | null
  // « SESSION » (soignants de la séance) et des identifiants de rôles du service.
  absenceNotify: string[]
}

export type PortalSettings = PortalSettingsInput & {
  id: string
  name: string
  stats: { invites: number; ouverts: number; absences: number }
}

const call = async <T>(
  path: string,
  init: RequestInit | undefined,
  defaultMessage: string,
): Promise<T> => {
  const response = await fetchWithAuth(
    `${tenantApiUrl()}${path}`,
    init?.body
      ? { ...init, headers: { 'Content-Type': 'application/json' } }
      : init,
  )
  if (!response.ok) {
    throw new ApiError(response.status, defaultMessage, {
      message: (await messageDuServeur(response)) ?? defaultMessage,
    })
  }
  return (response.status === 204 ? null : await response.json()) as T
}

const portal = (patientID: string) =>
  `/patient-portal/${encodeURIComponent(patientID)}`

export const PatientPortalApi = {
  status: (patientID: string) =>
    call<PortalStatus>(
      portal(patientID),
      undefined,
      "Impossible de charger l'espace patient",
    ),

  invite: (patientID: string, email?: string) =>
    call<{ link: string; status: PortalStatus }>(
      `${portal(patientID)}/invite`,
      { method: 'POST', body: JSON.stringify(email ? { email } : {}) },
      "Impossible d'envoyer l'invitation",
    ),

  revoke: (patientID: string) =>
    call<PortalStatus>(
      `${portal(patientID)}/revoke`,
      { method: 'POST', body: '{}' },
      "Impossible de couper l'accès",
    ),

  shareDocument: (
    patientID: string,
    body: { title: string; fileName: string; mimeType: string; base64: string },
  ) =>
    call<PortalDocument>(
      `${portal(patientID)}/documents`,
      { method: 'POST', body: JSON.stringify(body) },
      'Impossible de partager le document',
    ),

  // Le PDF remis, pour l'aperçu de l'équipe (n'est pas compté comme lu par le patient).
  documentFile: async (
    patientID: string,
    documentId: string,
  ): Promise<Blob> => {
    const response = await fetchWithAuth(
      `${tenantApiUrl()}${portal(patientID)}/documents/${encodeURIComponent(documentId)}/file`,
    )
    if (!response.ok) {
      throw new ApiError(response.status, "Impossible d'ouvrir le document", {
        message:
          (await messageDuServeur(response)) ??
          "Impossible d'ouvrir le document",
      })
    }
    return response.blob()
  },

  deleteDocument: (patientID: string, documentId: string) =>
    call<null>(
      `${portal(patientID)}/documents/${encodeURIComponent(documentId)}`,
      { method: 'DELETE' },
      'Impossible de retirer le document',
    ),

  settings: () =>
    call<PortalSettings>(
      '/patient-portal-settings',
      undefined,
      "Impossible de charger les réglages de l'espace patient",
    ),

  updateSettings: (body: PortalSettingsInput) =>
    call<PortalSettings>(
      '/patient-portal-settings',
      { method: 'PUT', body: JSON.stringify(body) },
      "Impossible d'enregistrer les réglages",
    ),
}
