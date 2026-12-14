import type { TonEtiquette } from '../components/table/etiquette.tsx'
import type { LocationKind } from '../types/location.ts'

// Libellé court (filtre, étiquette) et long (réglage) de chaque type de salle.
export const LOCATION_KINDS: Record<
  LocationKind,
  { court: string; long: string; ton: TonEtiquette }
> = {
  PLATEAU: { court: 'Plateau', long: 'Plateau technique', ton: 'primaire' },
  GROUPE: { court: 'Groupe', long: 'Salle de groupe', ton: 'succes' },
  ATELIER: { court: 'Atelier', long: 'Atelier', ton: 'alerte' },
  CONSULTATION: {
    court: 'Consultation',
    long: 'Bureau de consultation',
    ton: 'neutre',
  },
}

export const LOCATION_KIND_VALUES = Object.keys(
  LOCATION_KINDS,
) as LocationKind[]

export const LOCATION_KIND_OPTIONS = LOCATION_KIND_VALUES.map((value) => ({
  value,
  label: LOCATION_KINDS[value].long,
}))
