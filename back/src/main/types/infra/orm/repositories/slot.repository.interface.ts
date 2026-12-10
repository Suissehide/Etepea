import type {
  Location,
  PathwayTemplate,
  Prisma,
  Slot,
} from '../../../../../generated/client'
import type { AppointmentWithPatientsRepo } from './appointment.repository.interface'
import type { PathwayEntityRepo } from './pathway.repository.interface'
import type { SoignantEntityRepo } from './soignant.repository.interface'

export type SlotEntityRepo = Slot
// Réglages portés par le créneau, soignants aplatis (voir flattenSlot).
export type SlotWithSoignantsRepo = SlotEntityRepo & {
  soignants: SoignantEntityRepo[]
}
export type SlotWithSettingsAndAppointmentsRepo = SlotWithSoignantsRepo & {
  appointments: AppointmentWithPatientsRepo[]
}
export type PathwayWithTemplateRepo = PathwayEntityRepo & {
  template: PathwayTemplate | null
}
// `location` toujours presente ici : `slotInclude` inclut `slotSettingsInclude` au complet pour ce DTO.
export type SlotDTORepo = SlotWithSoignantsRepo & {
  location?: Location | null
  internal?: boolean
  pathway: PathwayWithTemplateRepo | null
  appointments: AppointmentWithPatientsRepo[]
}
// Le repository pose serviceId/establishmentId (tenant) lui-même : l'appelant
// ne les fournit pas.
//
// `pathwayID` est exclu lui aussi. C'est une référence scalaire simple : la
// clé étrangère ne porte pas `serviceId`, un identifiant de parcours d'un
// autre service passerait donc sans aucun contrôle. L'unique voie légitime
// pour rattacher un créneau à un parcours est le `connect` composite interne
// à PathwayRepository — l'invariant est ainsi vrai par construction, sans
// vérification applicative à maintenir. Seule autre voie : la copie d'un
// créneau (`copiedFromSlotID`), dont le parcours est relu dans le service courant.
// `stepID` n'est posé que par l'instanciation d'un parcours (id relu dans le service) ou
// hérité de l'original par une copie ; aucun corps de requête ne le porte.
export type SlotCreateEntityRepo = Omit<
  Prisma.SlotUncheckedCreateInput,
  | 'appointments'
  | 'establishmentId'
  | 'pathwayID'
  | 'serviceId'
  | 'soignantLinks'
> & {
  soignantIDs?: string[]
}
export type SlotUpdateEntityRepo = Omit<
  Prisma.SlotUncheckedUpdateInput,
  | 'appointments'
  | 'establishmentId'
  | 'pathwayID'
  | 'serviceId'
  | 'soignantLinks'
  | 'stepID'
> & {
  soignantIDs?: string[]
}

export type SlotDateRangeRepo = {
  from?: Date
  to?: Date
  patientID?: string
  pathwaysOfPatientID?: string
}

export interface SlotRepositoryInterface {
  findAll: (dateRange?: SlotDateRangeRepo) => Promise<SlotDTORepo[]>
  findByID: (id: string) => Promise<SlotDTORepo>
  create: (
    slotCreateParams: SlotCreateEntityRepo,
    copiedFromSlotID?: string,
  ) => Promise<SlotDTORepo>
  update: (
    slotID: string,
    slotUpdateParams: SlotUpdateEntityRepo,
  ) => Promise<SlotDTORepo>
  delete: (slotID: string) => Promise<SlotEntityRepo>
}
