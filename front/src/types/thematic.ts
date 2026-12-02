import type { ThematicRole } from '../constants/thematic.constant.ts'

export type Thematic = {
  id: string
  name: string
  duration?: number | null
  /** Consigne affichee au patient dans le PDF du programme. */
  pdfNotice?: string | null
  role?: ThematicRole | null
  /** MDS-71 : créneaux sans patient, visibles seulement dans le Planning. */
  internal?: boolean
  soignants: { id: string; name: string }[]
}

export type CreateThematicParams = {
  name: string
  duration?: number | null
  pdfNotice?: string | null
  role?: ThematicRole | null
  /** MDS-71 : créneaux sans patient, visibles seulement dans le Planning. */
  internal?: boolean
  soignantIDs: string[]
  subThematicIDs?: string[]
}

export type UpdateThematicParams = {
  id: string
  name?: string
  duration?: number | null
  pdfNotice?: string | null
  role?: ThematicRole | null
  /** MDS-71 : créneaux sans patient, visibles seulement dans le Planning. */
  internal?: boolean
  soignantIDs?: string[]
  subThematicIDs?: string[]
  /** `true` archive, `false` restaure. */
  archived?: boolean
}

export type SubThematic = {
  id: string
  name: string
  duration: number
  role: ThematicRole | null
  thematics: { id: string; name: string }[]
}

export type SubThematicParams = {
  name?: string
  duration?: number
  role?: ThematicRole | null
  thematicIDs?: string[]
  /** `true` archive, `false` restaure. */
  archived?: boolean
}
