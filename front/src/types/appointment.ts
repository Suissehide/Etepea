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
  thematic?: string
  thematicId?: string | null
  /** Ambulatoire, hospitalisation ou téléphonique. */
  type?: string | null
  appointmentPatients: AppointmentPatient[]
  conflicts?: PlanningConflict[]
}

export type CreateAppointmentParams = Pick<
  Appointment,
  'startDate' | 'endDate' | 'thematicId' | 'type'
> & { slotID: string; patientIDs: string[]; transmissionNotes?: string }

export type UpdateAppointmentParams = Pick<
  Appointment,
  'id' | 'thematicId' | 'type'
> & { slotID?: string; appointmentPatients: UpdateAppointmentPatientParams[] }
