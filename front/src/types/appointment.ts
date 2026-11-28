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
  appointmentPatients: AppointmentPatient[]
  conflicts?: PlanningConflict[]
}

export type CreateAppointmentParams = Pick<
  Appointment,
  'startDate' | 'endDate' | 'thematicId'
> & { slotID: string; patientIDs: string[]; transmissionNotes?: string }

export type UpdateAppointmentParams = Pick<Appointment, 'id' | 'thematicId'> & {
  slotID?: string
  appointmentPatients: UpdateAppointmentPatientParams[]
}
