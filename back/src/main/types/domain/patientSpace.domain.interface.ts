import type {
  PatientAccountEntity,
  PatientDocumentFile,
  PatientDocumentForStaff,
  PatientDocumentSummary,
  PatientPortalLogEntity,
} from '../infra/orm/repositories/patientSpace.repository.interface'

export type PatientJwtPayload = {
  sub: string
  tv: number
}

export type PatientTokens = { accessToken: string; refreshToken: string }

export type PatientServiceInfo = {
  id: string
  name: string
  phone: string | null
  hours: string | null
  absenceDelayHours: number
  color: string | null
  logoId: string | null
}

export type PatientPortalSettings = PatientServiceInfo & {
  absenceNotify: string[]
  stats: { invites: number; ouverts: number; absences: number }
}

export type PatientPortalSettingsInput = {
  phone: string | null
  hours: string | null
  absenceDelayHours: number
  color: string | null
  logoId: string | null
  absenceNotify: string[]
}

export type PatientLoginStart = {
  maskedEmail: string
  establishmentName: string
  service: PatientServiceInfo | null
}

// Un proche tel que le patient le voit, et tel que l'équipe le voit.
export type PatientCaregiver = {
  id: string
  name: string
  relation: string | null
  email: string
  scopes: string[]
  createdAt: Date
  lastLoginAt: Date | null
  invitationPending: boolean
}

export type PatientCaregiverInput = {
  name: string
  relation: string | null
  email: string
  scopes: string[]
}

export type PatientMe = {
  // Connecté comme proche du patient : son nom et ce qu'il peut voir ; null pour le patient.
  proche: { name: string; scopes: string[] } | null
  firstName: string
  lastName: string
  email: string
  termsAcceptedAt: Date | null
  termsVersion: string | null
  establishmentName: string
  services: PatientServiceInfo[]
}

export type PatientAppointment = {
  id: string
  serviceId: string
  startDate: Date
  endDate: Date
  type: string | null
  title: string
  location: string | null
  isIndividual: boolean
  absenceAnnouncedAt: Date | null
  canAnnounceAbsence: boolean
}

export type PatientPortalStatus = {
  account: {
    email: string
    createdAt: Date
    revokedAt: Date | null
    lastLoginAt: Date | null
    termsAcceptedAt: Date | null
    termsVersion: string | null
    invitationPending: boolean
    // Rappels choisis par le patient (MDS-84), et appareils où la notification peut arriver.
    reminderPush: boolean
    reminderEmail: boolean
    pushDevices: number
  } | null
  // `by` : nom du proche auteur de l'action, null pour le patient.
  logs: (PatientPortalLogEntity & { by: string | null })[]
  caregivers: PatientCaregiver[]
  documents: PatientDocumentForStaff[]
  patientEmail: string | null
}

export type PatientParcours = {
  serviceId: string
  serviceName: string
  seances: {
    title: string
    startDate: Date
    etat: 'faite' | 'a_venir' | 'manquee' | 'passee'
  }[]
  objectifs: { texte: string; statut: string; echeance: string | null }[]
}

export interface PatientSpaceDomainInterface {
  // Connexion.
  requestLink(email: string): Promise<void>
  startLogin(token: string): Promise<PatientLoginStart>
  verifyCode(
    token: string,
    code: string,
  ): Promise<PatientTokens & { me: PatientMe }>
  refresh(refreshToken: string): Promise<PatientTokens & { me: PatientMe }>
  authenticate(accessToken: string): Promise<PatientAccountEntity>
  signOut(account: PatientAccountEntity): Promise<void>

  // Espace du patient connecté.
  me(account: PatientAccountEntity): Promise<PatientMe>
  acceptTerms(
    account: PatientAccountEntity,
    version: string,
  ): Promise<PatientMe>
  renounce(account: PatientAccountEntity): Promise<void>
  appointments(account: PatientAccountEntity): Promise<PatientAppointment[]>
  parcours(account: PatientAccountEntity): Promise<PatientParcours[]>
  announceAbsence(
    account: PatientAccountEntity,
    input: { serviceId: string; appointmentId: string; note: string | null },
  ): Promise<PatientAppointment>
  documents(account: PatientAccountEntity): Promise<PatientDocumentSummary[]>
  documentFile(
    account: PatientAccountEntity,
    serviceId: string,
    documentId: string,
  ): Promise<PatientDocumentFile>
  caregivers(account: PatientAccountEntity): Promise<PatientCaregiver[]>
  inviteCaregiver(
    account: PatientAccountEntity,
    input: PatientCaregiverInput,
  ): Promise<PatientCaregiver[]>
  updateCaregiver(
    account: PatientAccountEntity,
    caregiverId: string,
    scopes: string[],
  ): Promise<PatientCaregiver[]>
  removeCaregiver(
    account: PatientAccountEntity,
    caregiverId: string,
  ): Promise<PatientCaregiver[]>

  // Côté soignant, sous le tenant de la requête.
  portalStatus(patientId: string): Promise<PatientPortalStatus>
  invite(
    patientId: string,
    input: { email?: string; createdBy: string },
  ): Promise<{ link: string; status: PatientPortalStatus }>
  revoke(patientId: string): Promise<PatientPortalStatus>
  shareDocument(
    patientId: string,
    input: {
      title: string
      fileName: string
      mimeType: string
      base64: string
      sharedBy: string
    },
  ): Promise<PatientDocumentSummary>
  deleteDocument(patientId: string, documentId: string): Promise<void>
  staffDocumentFile(
    patientId: string,
    documentId: string,
  ): Promise<PatientDocumentFile>
  settings(): Promise<PatientPortalSettings>
  updateSettings(
    input: PatientPortalSettingsInput,
  ): Promise<PatientPortalSettings>
  logo(
    account: PatientAccountEntity,
    serviceId: string,
  ): Promise<{ mimeType: string; base64: string }>
}
