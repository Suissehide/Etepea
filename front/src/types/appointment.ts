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
  /** Motif du rendez-vous — saisi sur un créneau individuel uniquement. */
  motif?: string | null
  appointmentPatients: AppointmentPatient[]
  conflicts?: PlanningConflict[]
}

export type CreateAppointmentParams = Pick<
  Appointment,
  'startDate' | 'endDate' | 'thematicId' | 'type' | 'motif'
> & { slotID: string; patientIDs: string[]; transmissionNotes?: string }

export type UpdateAppointmentParams = Pick<
  Appointment,
  'id' | 'thematicId' | 'type' | 'motif'
> & { slotID?: string; appointmentPatients: UpdateAppointmentPatientParams[] }
