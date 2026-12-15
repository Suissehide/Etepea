import type {
  AppointmentPatient,
  UpdateAppointmentPatientParams,
} from './appointmentPatient.ts'
import type { PlanningConflict, Slot } from './slot.ts'

export type Appointment = {
  id: string
  startDate: string
  endDate: string
  slot: Slot
  subThematic?: string
  subThematicId?: string | null
  /** Ambulatoire, hospitalisation ou téléphonique. */
  type?: string | null
  appointmentPatients: AppointmentPatient[]
  conflicts?: PlanningConflict[]
}

export type CreateAppointmentParams = Pick<
  Appointment,
  'startDate' | 'endDate' | 'subThematicId' | 'type'
> & {
  slotID: string
  patientIDs: string[]
  transmissionNotes?: string
  convocationSent?: boolean
}

export type UpdateAppointmentParams = Pick<
  Appointment,
  'id' | 'subThematicId' | 'type'
> & { slotID?: string; appointmentPatients: UpdateAppointmentPatientParams[] }
