import type { PatientAccessLog } from '../../../generated/client'
import type {
  PatientAccessLogPage,
  PatientAccessLogPageParams,
  PlatformAccessLogFilters,
} from '../infra/orm/repositories/patientAccessLog.repository.interface'

// Quatre événements, jamais de contenu clinique. `echecsInscription.consultes` : la réponse porte
// `patientId` et un motif libre.
export type AccessAction =
  | 'dossier.ouvert'
  | 'sousDossier.ouvert'
  | 'echecsInscription.consultes'
  | 'export'
  | 'bilan.exporte'

// `patientId` optionnel pour l'export (une ligne sans patient) ; la clé étrangère composite en
// `MATCH SIMPLE` tolère la nullité.
export type RecordAccessInput = {
  patientId?: string
  userID: string
  userFirstName: string | null
  userLastName: string | null
  action: AccessAction
  exportCount?: number
  exportFilters?: string
}

// Le schéma Zod borne ce qui sort, pas ce type.
export type PatientAccessLogEntityDomain = PatientAccessLog

export interface PatientAccessLogDomainInterface {
  record: (input: RecordAccessInput) => Promise<void>
  findByPatientInService: (
    patientId: string,
    params: PatientAccessLogPageParams,
  ) => Promise<PatientAccessLogPage>
  findByPatientInEstablishment: (
    patientId: string,
    params: PatientAccessLogPageParams,
  ) => Promise<PatientAccessLogPage>
  findAllPlatformWide: (
    filters: PlatformAccessLogFilters,
  ) => Promise<PatientAccessLogPage>
  // Purge planifiee, retention parametrable (`config.logRetentionMonths`),
  // meme forme qu'`ActivityLogDomainInterface.cleanup`.
  cleanup: () => Promise<{ deleted: number }>
}
