import type { Patient } from './patient.ts'

export type AppointmentPatient = {
  id?: string
  accompanying?: string
  status?: string
  rejectionReason?: string
  transmissionNotes?: string
  convocationSent?: boolean
  // Annoncée par le patient depuis son espace (lecture seule).
  absenceAnnouncedAt?: string | null
  absenceNote?: string | null
  patient: Patient
}

export type CreateAppointmentPatientParams = Pick<
  AppointmentPatient,
  | 'accompanying'
  | 'status'
  | 'rejectionReason'
  | 'transmissionNotes'
  | 'convocationSent'
> & { patientID: string }

export type UpdateAppointmentPatientParams = Pick<
  AppointmentPatient,
  | 'id'
  | 'accompanying'
  | 'status'
  | 'rejectionReason'
  | 'transmissionNotes'
  | 'convocationSent'
> & { patientID: string }
