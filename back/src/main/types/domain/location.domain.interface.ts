import type { Location } from '../../../generated/client'

export type LocationEntityDomain = Location
export type LocationCreateEntityDomain = {
  name: string
  kind?: string | null
  capacity?: number | null
}
export type LocationUpdateEntityDomain = {
  name?: string
  kind?: string | null
  capacity?: number | null
  // `true` archive, `false` restaure.
  archived?: boolean
}

export interface LocationDomainInterface {
  findAll: (archived?: boolean) => Promise<LocationEntityDomain[]>
  findByID: (locationID: string) => Promise<LocationEntityDomain>
  create: (
    locationCreateParams: LocationCreateEntityDomain,
  ) => Promise<LocationEntityDomain>
  update: (
    locationID: string,
    locationUpdateParams: LocationUpdateEntityDomain,
  ) => Promise<LocationEntityDomain>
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
