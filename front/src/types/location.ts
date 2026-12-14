export type LocationKind = 'PLATEAU' | 'GROUPE' | 'ATELIER' | 'CONSULTATION'

export type Location = {
  id: string
  name: string
  kind?: LocationKind | null
  /** Patients que la salle accueille. */
  capacity?: number | null
}

export type CreateLocationParams = {
  name: string
}

export type UpdateLocationParams = {
  id: string
  name?: string
  kind?: LocationKind | null
  capacity?: number | null
  /** `true` archive, `false` restaure. */
  archived?: boolean
}
