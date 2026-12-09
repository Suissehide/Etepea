import type { PatientAccessLog } from '../../../../../generated/client'

export type PatientAccessLogEntityRepo = PatientAccessLog

// Établissement et service posés par le dépôt depuis le contexte ; `accesParOctroi` calculé par le
// domaine.
export type PatientAccessLogCreateEntityRepo = {
  // Optionnel : une ligne d'export n'a pas d'identifiant de patient
  // (voir le commentaire de `RecordAccessInput`, types/domain/patientAccessLog.domain.interface.ts).
  patientId?: string
  userID: string
  userFirstName: string | null
  userLastName: string | null
  action: string
  exportCount?: number
  exportFilters?: string
  accesParOctroi: boolean
}

// Mêmes filtres que `PlatformAccessLogFilters` d'activityLog, dupliqués. `sansEtablissement` n'est
// jamais lu ici (non nullable, refusé par le schéma HTTP).
export type PlatformAccessLogFilters = {
  establishmentId?: string
  sansEtablissement?: boolean
  compte?: string
  action?: string
  page: number
  pageSize: number
}

// Une page et le total hors page ; l'appelant recopie `page`/`pageSize`.
export type PatientAccessLogPage = {
  data: PatientAccessLogEntityRepo[]
  total: number
}

export type PatientAccessLogPageParams = {
  page: number
  pageSize: number
}

export interface PatientAccessLogRepositoryInterface {
  create: (
    params: PatientAccessLogCreateEntityRepo,
  ) => Promise<PatientAccessLogEntityRepo>
  // `findByPatientInService` : service courant. `findByPatientInEstablishment` : tous les services de
  // l'établissement, pour l'administrateur.
  findByPatientInService: (
    patientId: string,
    params: PatientAccessLogPageParams,
  ) => Promise<PatientAccessLogPage>
  findByPatientInEstablishment: (
    patientId: string,
    params: PatientAccessLogPageParams,
  ) => Promise<PatientAccessLogPage>
  // La TROISIEME lecture, a l'echelle de la PLATEFORME entiere -- sous
  // `runAsSuperAdmin`, jamais sous un tenant. Voir le commentaire sur l'implementation.
  findAllPlatformWide: (
    filters: PlatformAccessLogFilters,
  ) => Promise<PatientAccessLogPage>
  // Purge planifiee (retention parametrable, voir PatientAccessLogDomain.
  // cleanup). Voir le commentaire de l'implementation pour le mecanisme de bornage.
  deleteOlderThan: (date: Date) => Promise<number>
}
