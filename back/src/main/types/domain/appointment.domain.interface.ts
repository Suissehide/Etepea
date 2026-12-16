import type { Appointment } from '../../../generated/client'
import type {
  AnnouncedAbsenceRepo,
  AppointmentCreateEntityRepo,
  AppointmentUpdateEntityRepo,
  ConvocationToSendRepo,
} from '../infra/orm/repositories/appointment.repository.interface'
import type {
  AppointmentPatientEntityDomain,
  AppointmentPatientUpdateEntityDomain,
} from './appointmentPatient.domain.interface'
import type { PatientEntityDomain } from './patient.domain.interface'

export type AppointmentEntityDomain = Appointment
export type AppointmentWithPatients = AppointmentEntityDomain & {
  appointmentPatients: (AppointmentPatientEntityDomain & {
    patient: PatientEntityDomain
  })[]
}
export type AppointmentCreateEntityDomain = Pick<
  AppointmentCreateEntityRepo,
  | 'startDate'
  | 'endDate'
  | 'subThematicId'
  | 'type'
  | 'transmissionNotes'
  | 'convocationSent'
> & { slotID: string; patientIDs: string[] }
export type AppointmentUpdateEntityDomain = Pick<
  AppointmentUpdateEntityRepo,
  'startDate' | 'endDate' | 'subThematicId' | 'type'
> & {
  slotID?: string
  // Optionnel : si absent, les participants ne sont pas modifiés ;
  // un tableau vide supprime explicitement le rendez-vous.
  appointmentPatients?: AppointmentPatientUpdateEntityDomain[]
}

export interface AppointmentDomainInterface {
  findAll: () => Promise<AppointmentEntityDomain[]>
  findConvocationsToSend: () => Promise<ConvocationToSendRepo[]>
  findAnnouncedAbsences: () => Promise<AnnouncedAbsenceRepo[]>
  setAbsenceHandled: (
    appointmentID: string,
    appointmentPatientID: string,
    handled: boolean,
    userID: string,
  ) => Promise<void>
  findByID: (appointmentID: string) => Promise<AppointmentEntityDomain>
  create: (
    appointmentCreateParams: AppointmentCreateEntityDomain,
    userID: string,
  ) => Promise<AppointmentEntityDomain>
  update: (
    appointmentID: string,
    appointmentUpdateParams: AppointmentUpdateEntityDomain,
    userID: string,
  ) => Promise<AppointmentEntityDomain>
  setConvocationSent: (
    appointmentID: string,
    appointmentPatientID: string,
    convocationSent: boolean,
    userID: string,
  ) => Promise<void>
  setPresenceStatus: (
    appointmentID: string,
    appointmentPatientID: string,
    status: 'yes' | 'no' | null,
    userID: string,
  ) => Promise<void>
  delete: (
    appointmentID: string,
    userID: string,
  ) => Promise<AppointmentEntityDomain>
}
