import type { Location, LocationKind } from '../../../../../generated/client'

export type LocationEntityRepo = Location
export type LocationCreateEntityRepo = {
  name: string
  kind?: LocationKind | null
  capacity?: number | null
}
export type LocationUpdateEntityRepo = {
  name?: string
  kind?: LocationKind | null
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
}
