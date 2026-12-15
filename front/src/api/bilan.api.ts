import { tenantApiUrl } from '../constants/config.constant.ts'
import { handleHttpError } from '../libs/httpErrorHandler.ts'
import type { DiagnosticEducatif } from '../types/diagnosticEducatif.ts'
import type { Education } from '../types/education.ts'
import { fetchWithAuth } from './fetchWithAuth.ts'

export type BilanData = {
  diagnostics: DiagnosticEducatif[]
  education?: Partial<Education>
}

export const BilanApi = {
  // Lecture journalisée côté back (« Bilan éducatif exporté »).
  get: async (patientID: string): Promise<BilanData> => {
    const res = await fetchWithAuth(
      `${tenantApiUrl()}/patient/${patientID}/bilan`,
      { method: 'GET' },
    )
    if (!res.ok) {
      handleHttpError(res, {}, 'Impossible de préparer le bilan éducatif')
    }
    return res.json()
  },
}
