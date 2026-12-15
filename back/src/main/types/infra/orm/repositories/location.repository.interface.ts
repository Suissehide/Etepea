import type { Location } from '../../../../../generated/client'

export type LocationEntityRepo = Location
export type LocationCreateEntityRepo = {
  name: string
  kind?: string | null
  capacity?: number | null
}
export type LocationUpdateEntityRepo = {
  name?: string
  kind?: string | null
  capacity?: number | null
  // `true` archive, `false` restaure.
  archived?: boolean
}

export interface LocationRepositoryInterface {
  findAll: (archived?: boolean) => Promise<LocationEntityRepo[]>
  findByID: (locationID: string) => Promise<LocationEntityRepo>
  create: (
    locationCreateParams: LocationCreateEntityRepo,
  ) => Promise<LocationEntityRepo>
  update: (
    locationID: string,
    locationUpdateParams: LocationUpdateEntityRepo,
  ) => Promise<LocationEntityRepo>
  // Suppression definitive : refusee si la ligne n'est pas archivee,
  // ou si quoi que ce soit la reference encore.
  deleteForever: (locationID: string) => Promise<void>
  findKinds: () => Promise<string[]>
  // `from` : nom d'avant d'un type renommé ; un type absent de la liste est retiré des salles.
  findKindTons: () => Promise<Record<string, string>>
  saveKinds: (
    kinds: { name: string; from?: string; ton?: string }[],
  ) => Promise<string[]>
}
