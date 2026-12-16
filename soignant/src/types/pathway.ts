import type { TimeOfDay } from './patient.ts'

export type Pathway = {
  id: string
  startDate: string
  pathwayTemplateID?: string
  template?: {
    id: string
    name: string
    color: string
    mainTag: string
    secondaryTags: string[]
    draft?: boolean
  } | null
  slots?: {
    id: string
    startDate: string
    endDate: string
  }[]
}

export type CreatePathwayParams = Pick<Pathway, 'startDate'>
export type InstantiatePathwayParams = Pick<
  Pathway,
  'startDate' | 'pathwayTemplateID'
>
export type UpdatePathwayParams = Pick<Pathway, 'id' | 'startDate'>

export type RegeneratePathwaysParams = {
  pathwayTemplateIDs: string[]
  fromDate: string
  weekdays?: number[]
  timeOfDay?: TimeOfDay
}

export type RegeneratePathwaysResult = {
  pathwaysUpdated: number
  slotsDeleted: number
  slotsKept: number
  slotsCreated: number
}

export type RefreshAppearanceResult = {
  pathwaysUpdated: number
  slotsUpdated: number
  slotsUnmatched: number
}

export type TrackingAppointment = {
  appointmentId: string
  appointmentPatientId: string
  date: string
  status: string | null
}

export type TrackingPatient = {
  id: string
  firstName: string
  lastName: string
  appointments: TrackingAppointment[]
}

export type TrackingPathway = {
  id: string
  startDate: string
  endDate: string | null
  template: {
    id: string
    name: string
    color: string
    mainTag: string
    secondaryTags: string[]
  } | null
  patients: TrackingPatient[]
}
