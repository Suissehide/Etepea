import type { Location } from './location.ts'
import type { PathwayTemplate } from './pathwayTemplate.ts'
import type { Soignant } from './soignant.ts'

export type SlotTemplate = {
  id: string
  startTime: string
  endTime: string
  offsetDays?: number
  thematic?: string
  thematicId?: string | null
  /** Thématique interne (MDS-71) : créneau réservé au Planning. */
  internal?: boolean
  locationID?: string | null
  isIndividual?: boolean
  capacity?: number
  color?: string
  description?: string

  soignants: Soignant[]
  template?: PathwayTemplate
  location?: Location | null
}

export type CreateSlotTemplateParams = Omit<
  SlotTemplate,
  'id' | 'soignants' | 'template' | 'location' | 'thematic'
> & {
  soignantIDs: string[]
  templateID?: string
}
export type UpdateSlotTemplateParams = Omit<
  SlotTemplate,
  'soignants' | 'template' | 'location' | 'startTime' | 'endTime' | 'thematic'
> & {
  offsetDays?: number
  startTime?: string
  endTime?: string
  soignantIDs?: string[]
}
