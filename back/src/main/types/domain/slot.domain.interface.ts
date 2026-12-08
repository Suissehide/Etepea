import type { Location } from '../../../generated/client'
import type {
  ConflictSlot,
  PlanningConflict,
} from '../../utils/planning-conflicts'
import type {
  SlotCreateEntityRepo,
  SlotDateRangeRepo,
  SlotEntityRepo,
  SlotUpdateEntityRepo,
} from '../infra/orm/repositories/slot.repository.interface'
import type { AppointmentWithPatients } from './appointment.domain.interface'
import type { PathwayEntityDomain } from './pathway.domain.interface'
import type { SoignantEntityDomain } from './soignant.domain.interface'

export type SlotEntityDomain = SlotEntityRepo
export type SlotDateRangeDomain = SlotDateRangeRepo
// `location` : voir le commentaire de SlotDTORepo, dont ce type est le miroir.
export type SlotDTODomain = SlotEntityDomain & {
  soignants: SoignantEntityDomain[]
  location?: Location | null
  internal?: boolean
  pathway: PathwayEntityDomain | null
  appointments: AppointmentWithPatients[]
}
// Miroirs de SlotCreateEntityRepo / SlotUpdateEntityRepo (voir leurs notes).
export type SlotCreateEntityDomain = SlotCreateEntityRepo
export type SlotUpdateEntityDomain = SlotUpdateEntityRepo

export interface SlotDomainInterface {
  findAll: (dateRange?: SlotDateRangeDomain) => Promise<SlotDTODomain[]>
  findByID: (slotID: string) => Promise<SlotDTODomain>
  create: (
    slotCreateParams: SlotCreateEntityDomain,
    copiedFromSlotID?: string,
  ) => Promise<SlotDTODomain>
  update: (
    slotID: string,
    slotUpdateParams: SlotUpdateEntityDomain,
    userID: string,
  ) => Promise<SlotDTODomain>
  delete: (slotID: string, userID: string) => Promise<SlotEntityDomain>
  findConflicts: (dateRange: {
    from: Date
    to: Date
  }) => Promise<PlanningConflict[]>
  conflictsOf: (slotOrID: string | ConflictSlot) => Promise<PlanningConflict[]>
}
