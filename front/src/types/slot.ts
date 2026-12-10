import type { Appointment } from './appointment.ts'
import type { Location } from './location.ts'
import type { Pathway } from './pathway.ts'
import type { Soignant } from './soignant.ts'

// Réglages portés par le créneau lui-même (le parcours théorique n'en garde que le modèle).
export type SlotSettings = {
  thematic?: string
  thematicId?: string | null
  /** Thématique interne : créneau réservé au Planning. */
  internal?: boolean
  locationID?: string | null
  isIndividual?: boolean
  capacity?: number | null
  color?: string
  description?: string | null
  soignants: Soignant[]
  location?: Location | null
}

export type Slot = SlotSettings & {
  id: string
  startDate: string
  endDate: string
  locked: boolean
  archivedAt?: string | null
  appointments: Appointment[]
  pathway?: Pathway
  /** Étape du parcours théorique dont vient le créneau, s'il en vient d'une. */
  stepID?: string | null
  conflicts?: PlanningConflict[]
}

export type PlanningConflict =
  | { type: 'salle'; slotIDs: string[]; locationID: string }
  | {
      type: 'patient'
      slotIDs: string[]
      appointmentIDs: string[]
      patientID: string
    }
  | {
      type: 'capacite'
      slotIDs: string[]
      appointmentID: string
      capacity: number
      count: number
    }

/** Dates seules (YYYY-MM-DD) en UTC, `to` exclusive. */
export type SlotDateRange = {
  from: string
  to: string
}

export type SlotQuery = Partial<SlotDateRange> & {
  patientID?: string
  pathwaysOfPatientID?: string
}

// Réglages saisis : `soignantIDs` remplace la liste entière des soignants.
export type SlotSettingsInput = Omit<
  SlotSettings,
  'soignants' | 'location' | 'thematic' | 'internal'
> & {
  soignantIDs?: string[]
}

// Pas de `pathwayID` : le back ne l'accepte pas en entree, le seul
// rattachement d'un creneau a un parcours se fait cote serveur.
export type CreateSlotParams = Pick<Slot, 'startDate' | 'endDate'> &
  SlotSettingsInput & {
    // Créneau dupliqué : le back rattache la copie au parcours (et à l'étape) de l'original.
    copiedFromSlotID?: string
  }
export type UpdateSlotParams = SlotSettingsInput & {
  id: string
  startDate?: string
  endDate?: string
  locked?: boolean
  archivedAt?: string | null
}
