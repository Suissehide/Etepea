export type Location = {
  id: string
  name: string
  /** Nom d'un des types de salle du service. */
  kind?: string | null
  /** Patients que la salle accueille. */
  capacity?: number | null
}

export type CreateLocationParams = {
  name: string
}

export type UpdateLocationParams = {
  id: string
  name?: string
  kind?: string | null
  capacity?: number | null
  /** `true` archive, `false` restaure. */
  archived?: boolean
}

/** `from` : nom d'avant, pour renommer le type sur les salles qui le portent. */
export type LocationKindEdit = {
  name: string
  from?: string
  // Ton d'étiquette choisi pour le type (components/table/etiquette.tsx).
  ton?: string
}
