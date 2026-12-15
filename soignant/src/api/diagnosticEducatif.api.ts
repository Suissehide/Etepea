import { apiUrl, tenantApiUrl } from '../constants/config.constant.ts'
import { handleHttpError, messageDuServeur } from '../libs/httpErrorHandler.ts'
import type {
  CreateDiagnosticEducatifParams,
  CreateDiagnosticEducatifTemplateParams,
  DiagnosticEducatif,
  DiagnosticEducatifPreset,
  DiagnosticEducatifTemplate,
  DiagnosticSection,
  UpdateDiagnosticEducatifParams,
  UpdateDiagnosticEducatifTemplateParams,
} from '../types/diagnosticEducatif.ts'
import { fetchWithAuth } from './fetchWithAuth.ts'

export const DiagnosticEducatifApi = {
  getByPatient: async (patientId: string): Promise<DiagnosticEducatif[]> => {
    const res = await fetchWithAuth(
      `${tenantApiUrl()}/patient/${patientId}/diagnostic`,
      { method: 'GET' },
    )
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de récupérer les diagnostics')
    }
    return res.json()
  },

  getByID: async (
    patientId: string,
    diagnosticId: string,
  ): Promise<DiagnosticEducatif> => {
    const res = await fetchWithAuth(
      `${tenantApiUrl()}/patient/${patientId}/diagnostic/${diagnosticId}`,
      { method: 'GET' },
    )
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de récupérer le diagnostic')
    }
    return res.json()
  },

  create: async (
    params: CreateDiagnosticEducatifParams,
  ): Promise<DiagnosticEducatif> => {
    const { patientId, ...body } = params
    const res = await fetchWithAuth(
      `${tenantApiUrl()}/patient/${patientId}/diagnostic`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    )
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de créer le diagnostic')
    }
    return res.json()
  },

  update: async (
    params: UpdateDiagnosticEducatifParams,
  ): Promise<DiagnosticEducatif> => {
    const { id, patientId, ...body } = params
    const res = await fetchWithAuth(
      `${tenantApiUrl()}/patient/${patientId}/diagnostic/${id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    )
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de mettre à jour le diagnostic')
    }
    return res.json()
  },

  delete: async (patientId: string, diagnosticId: string): Promise<void> => {
    const res = await fetchWithAuth(
      `${tenantApiUrl()}/patient/${patientId}/diagnostic/${diagnosticId}`,
      { method: 'DELETE' },
    )
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de supprimer le diagnostic')
    }
  },
}

export const DiagnosticEducatifTemplateApi = {
  getAll: async (archived = false): Promise<DiagnosticEducatifTemplate[]> => {
    const res = await fetchWithAuth(
      `${tenantApiUrl()}/diagnostic-template?archived=${archived}`,
      { method: 'GET' },
    )
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de récupérer les templates')
    }
    return res.json()
  },

  create: async (
    params: CreateDiagnosticEducatifTemplateParams,
  ): Promise<DiagnosticEducatifTemplate> => {
    const res = await fetchWithAuth(`${tenantApiUrl()}/diagnostic-template`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    })
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de créer le template')
    }
    return res.json()
  },

  update: async (
    params: UpdateDiagnosticEducatifTemplateParams,
  ): Promise<DiagnosticEducatifTemplate> => {
    const { id, ...body } = params
    const res = await fetchWithAuth(
      `${tenantApiUrl()}/diagnostic-template/${id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    )
    if (!res.ok) {
      const message = await messageDuServeur(res)
      handleHttpError(
        res,
        message ? { 409: { title: 'Modification refusée', message } } : {},
        'Impossible de mettre à jour le modèle',
      )
    }
    return res.json()
  },

  answerCounts: async (id: string): Promise<Record<string, number>> => {
    const res = await fetchWithAuth(
      `${tenantApiUrl()}/diagnostic-template/${id}/answer-counts`,
      { method: 'GET' },
    )
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de compter les réponses')
    }
    return res.json()
  },

  library: async (): Promise<DiagnosticEducatifPreset[]> => {
    const res = await fetchWithAuth(
      `${tenantApiUrl()}/diagnostic-template/library`,
      { method: 'GET' },
    )
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de lire la bibliothèque')
    }
    return res.json()
  },

  archive: async (id: string): Promise<void> => {
    const res = await fetchWithAuth(
      `${tenantApiUrl()}/diagnostic-template/${id}`,
      { method: 'DELETE' },
    )
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de supprimer le modèle')
    }
  },
}

// Bibliotheque Etepea cote super-admin : hors tenant, prefixe fixe.
const PRESETS_URL = () => `${apiUrl}/super-admin/diagnostic-presets`

export const DiagnosticPresetApi = {
  getAll: async (archived = false): Promise<DiagnosticEducatifPreset[]> => {
    const res = await fetchWithAuth(`${PRESETS_URL()}?archived=${archived}`, {
      method: 'GET',
    })
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de récupérer les modèles')
    }
    return res.json()
  },

  getByID: async (id: string): Promise<DiagnosticEducatifPreset> => {
    const res = await fetchWithAuth(`${PRESETS_URL()}/${id}`, {
      method: 'GET',
    })
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de récupérer le modèle')
    }
    return res.json()
  },

  create: async (params: {
    name: string
    sourceId?: string
  }): Promise<DiagnosticEducatifPreset> => {
    const res = await fetchWithAuth(PRESETS_URL(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    })
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de créer le modèle')
    }
    return res.json()
  },

  update: async ({
    id,
    ...body
  }: {
    id: string
    name?: string
    description?: string | null
    sections?: DiagnosticSection[]
    published?: boolean
    archived?: boolean
  }): Promise<DiagnosticEducatifPreset> => {
    const res = await fetchWithAuth(`${PRESETS_URL()}/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de mettre à jour le modèle')
    }
    return res.json()
  },
}
