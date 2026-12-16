import type { Appointment, Prisma } from '../../../../../generated/client'
import type {
  AppointmentPatientAddEntityRepo,
  AppointmentPatientEntityRepo,
  AppointmentPatientUpdateEntityRepo,
} from './appointmentPatient.repository.interface'
import type { PatientEntityRepo } from './patient.repository.interface'

export type AppointmentEntityRepo = Appointment
export type AppointmentWithPatientsRepo = AppointmentEntityRepo & {
  appointmentPatients: (AppointmentPatientEntityRepo & {
    patient: PatientEntityRepo
  })[]
}
// Forme de `findByID` seulement : la salle du créneau, pour le payload `moved`.
export type AppointmentWithSessionRepo = AppointmentWithPatientsRepo & {
  slot: { location: { name: string } | null }
}
// Le repository pose serviceId/establishmentId (tenant) lui-même :
// l'appelant ne les fournit pas. `appointmentPatients` (la relation brute
// Prisma) est omise au profit du seul `patientIDs` ci-dessous, que le
// repository transforme en lignes AppointmentPatient (par une création de
// premier niveau, pas une écriture imbriquée — voir le commentaire de
// `AppointmentRepository.create`).
export type AppointmentCreateEntityRepo = Omit<
  Prisma.AppointmentUncheckedCreateInput,
  'establishmentId' | 'serviceId' | 'appointmentPatients'
> & {
  slotID: string
  patientIDs: string[]
  transmissionNotes?: string
  convocationSent?: boolean
}
export type AppointmentUpdateEntityRepo = Omit<
  Prisma.AppointmentUncheckedUpdateInput,
  'establishmentId' | 'serviceId' | 'appointmentPatients'
> & {
  slotID?: string
  // Optionnel : si absent, les participants ne sont pas modifiés ;
  // un tableau vide supprime explicitement le rendez-vous.
  appointmentPatients?: AppointmentPatientUpdateEntityRepo[]
}

export type ConvocationToSendRepo = {
  id: string
  patient: {
    id: string
    firstName: string
    lastName: string
    birthDate: Date | null
  }
  appointment: {
    id: string
    startDate: Date
    type: Appointment['type']
    subThematic: { name: string } | null
    slot: { thematic: { name: string } | null }
  }
}

export type AnnouncedAbsenceRepo = ConvocationToSendRepo & {
  absenceAnnouncedAt: Date
  absenceNote: string | null
  absenceHandledAt: Date | null
}

export interface AppointmentRepositoryInterface {
  findAll: () => Promise<AppointmentEntityRepo[]>
  findConvocationsToSend: (from: Date) => Promise<ConvocationToSendRepo[]>
  findAnnouncedAbsences: (from: Date) => Promise<AnnouncedAbsenceRepo[]>
  setAbsenceHandled: (
    appointmentID: string,
    appointmentPatientID: string,
    handled: boolean,
  ) => Promise<void>
  findByID: (
    id: string,
  ) => Promise<
    AppointmentWithSessionRepo & { subThematic: { name: string } | null }
  >
  create: (
    appointmentCreateParams: AppointmentCreateEntityRepo,
  ) => Promise<AppointmentEntityRepo>
  // Meme forme que `findByID` (chaque branche relit via `appointmentInclude`), sans `slot`.
  update: (
    appointmentID: string,
    appointmentUpdateParams: AppointmentUpdateEntityRepo,
  ) => Promise<
    AppointmentWithPatientsRepo & { subThematic: { name: string } | null }
  >
  addPatientToAppointment: (
    appointmentPatientUpdateParams: AppointmentPatientAddEntityRepo,
  ) => Promise<AppointmentPatientEntityRepo>
  setConvocationSent: (
    appointmentID: string,
    appointmentPatientID: string,
    convocationSent: boolean,
  ) => Promise<void>
  setPresenceStatus: (
    appointmentID: string,
    appointmentPatientID: string,
    status: 'yes' | 'no' | null,
  ) => Promise<void>
  delete: (appointmentID: string) => Promise<AppointmentEntityRepo>
  deleteOrphanedByIds: (appointmentIDs: string[]) => Promise<number>
  findLastEndDateForPatient: (
    patientID: string,
    templateIDs: string[],
  ) => Promise<Date | null>
  findFirstStartDateForPatient: (
    patientID: string,
    templateIDs: string[],
    from: Date,
  ) => Promise<Date | null>
}
