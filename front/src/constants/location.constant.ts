import type { TonEtiquette } from '../components/table/etiquette.tsx'

const TONS_TYPES: TonEtiquette[] = [
  'primaire',
  'succes',
  'alerte',
  'neutre',
  'rose',
  'temporaire',
  'danger',
]

// Un type garde sa couleur tant qu'il garde sa place dans la liste du service.
export const tonDuType = (types: string[], type: string): TonEtiquette =>
  TONS_TYPES[Math.max(types.indexOf(type), 0) % TONS_TYPES.length] ?? 'neutre'
