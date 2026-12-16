import type { Tenant } from '../../../utils/tenant-context'

export type PatientAccountEntity = {
  id: string
  establishmentId: string
  patientId: string
  // Compte d'un proche (MDS-91) : celui du patient qui l'a invité.
  ownerId: string | null
  caregiverName: string | null
  caregiverRelation: string | null
  caregiverScopes: string[]
  email: string
  createdAt: Date
  revokedAt: Date | null
  lastLoginAt: Date | null
  termsAcceptedAt: Date | null
  termsVersion: string | null
  tokenVersion: number
  reminderPush: boolean
  reminderEmail: boolean
  linkTokenHash: string | null
  linkExpiresAt: Date | null
  codeHash: string | null
  codeExpiresAt: Date | null
  codeAttempts: number
}

export type PatientPortalLogEntity = {
  id: string
  accountId: string
  action: string
  detail: string | null
  createdAt: Date
}

export type PatientDocumentSummary = {
  id: string
  serviceId: string
  title: string
  fileName: string
  mimeType: string
  sharedAt: Date
  readAt: Date | null
}

export type PatientDocumentForStaff = PatientDocumentSummary & {
  sharedByName: string | null
}

export type PatientDocumentFile = {
  fileName: string
  mimeType: string
  bytes: Uint8Array
}

export type PatientServiceBranding = {
  id: string
  name: string
  portalPhone: string | null
  portalHours: string | null
  portalAbsenceDelayHours: number
  portalColor: string | null
  portalLogoAssetId: string | null
}

export type PatientServiceSettings = PatientServiceBranding & {
  portalAbsenceNotify: string[]
}

export type PatientPortalStats = {
  invites: number
  ouverts: number
  absences: number
}

export type AnnouncedAbsence = {
  row: PatientAppointmentRow
  appointmentId: string
  created: boolean
}

export type PatientAppointmentRow = {
  id: string
  serviceId: string
  startDate: Date
  endDate: Date
  type: string | null
  title: string
  location: string | null
  isIndividual: boolean
  absenceAnnouncedAt: Date | null
}

export type PatientParcoursRow = {
  title: string
  startDate: Date
  present: boolean | null
}

export interface PatientSpaceRepositoryInterface {
  // Côté soignant, sous le tenant de la requête.
  findAccountOfPatient(patientId: string): Promise<PatientAccountEntity | null>
  patientInService(patientId: string): Promise<{ email: string | null } | null>
  upsertInvitation(input: {
    patientId: string
    email: string
    createdBy: string
    linkTokenHash: string
    linkExpiresAt: Date
  }): Promise<PatientAccountEntity>
  revoke(accountId: string): Promise<void>
  logsOf(accountIds: string[], take: number): Promise<PatientPortalLogEntity[]>
  caregiversOf(
    ownerId: string,
    withRevoked?: boolean,
  ): Promise<PatientAccountEntity[]>
  createCaregiver(
    owner: PatientAccountEntity,
    input: {
      email: string
      name: string
      relation: string | null
      scopes: string[]
      linkTokenHash: string
      linkExpiresAt: Date
    },
  ): Promise<PatientAccountEntity>
  updateCaregiver(
    ownerId: string,
    caregiverId: string,
    data: { scopes: string[] } | 'revoke',
  ): Promise<boolean>
  revokeCaregiversOf(ownerId: string): Promise<void>
  documentsOfPatient(patientId: string): Promise<PatientDocumentSummary[]>
  documentsForStaff(patientId: string): Promise<PatientDocumentForStaff[]>
  pushDeviceCount(accountId: string): Promise<number>
  staffDocumentFile(
    patientId: string,
    documentId: string,
  ): Promise<PatientDocumentFile | null>
  createDocument(input: {
    patientId: string
    title: string
    fileName: string
    mimeType: string
    bytes: Uint8Array
    sharedBy: string
  }): Promise<PatientDocumentSummary>
  deleteDocument(patientId: string, documentId: string): Promise<boolean>
  serviceSettings(): Promise<PatientServiceSettings>
  updateServiceSettings(input: {
    portalPhone: string | null
    portalHours: string | null
    portalAbsenceDelayHours: number
    portalColor: string | null
    portalLogoAssetId: string | null
    portalAbsenceNotify: string[]
  }): Promise<PatientServiceSettings>
  imageOfService(assetId: string): Promise<boolean>
  rolesOfService(ids: string[]): Promise<string[]>
  portalStats(since: Date): Promise<PatientPortalStats>
  serviceLogo(
    serviceId: string,
  ): Promise<{ mimeType: string; bytes: Uint8Array } | null>

  // Côté patient, avant tout contexte (connexion, garde de session).
  findAccountById(id: string): Promise<PatientAccountEntity | null>
  findAccountByLinkHash(hash: string): Promise<PatientAccountEntity | null>
  findActiveAccountsByEmail(email: string): Promise<PatientAccountEntity[]>
  updateAccount(
    id: string,
    data: Partial<
      Pick<
        PatientAccountEntity,
        | 'linkTokenHash'
        | 'linkExpiresAt'
        | 'codeHash'
        | 'codeExpiresAt'
        | 'codeAttempts'
        | 'lastLoginAt'
        | 'termsAcceptedAt'
        | 'termsVersion'
        | 'revokedAt'
        | 'reminderPush'
        | 'reminderEmail'
      >
    > & { bumpTokenVersion?: boolean },
  ): Promise<PatientAccountEntity>
  log(accountId: string, action: string, detail?: string): Promise<void>
  establishmentName(establishmentId: string): Promise<string>
  // Seule traversée entre services : les services actifs qui suivent ce patient.
  servicesOfPatient(
    establishmentId: string,
    patientId: string,
  ): Promise<string[]>

  // Côté patient, sous un tenant posé par la garde patient (un service à la fois).
  patientIdentity(
    patientId: string,
  ): Promise<{ firstName: string; lastName: string }>
  serviceBranding(serviceId: string): Promise<PatientServiceBranding>
  appointmentsOf(
    patientId: string,
    from: Date,
  ): Promise<PatientAppointmentRow[]>
  announceAbsence(input: {
    patientId: string
    appointmentPatientId: string
    note: string | null
  }): Promise<AnnouncedAbsence | null>
  documentFile(
    patientId: string,
    documentId: string,
  ): Promise<PatientDocumentFile | null>
  runAs<T>(tenant: Tenant, fn: () => Promise<T>): Promise<T>
  parcoursOf(
    patientId: string,
  ): Promise<{ seances: PatientParcoursRow[]; education: unknown }>
}
