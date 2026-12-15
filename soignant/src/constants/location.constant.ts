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

// Pastille des selects, de la teinte du texte de l'étiquette.
const COULEURS_TONS: Record<TonEtiquette, string> = {
  primaire: 'var(--color-primary)',
  succes: '#15803d',
  alerte: '#d97706',
  neutre: '#6b7280',
  rose: '#be185d',
  temporaire: 'var(--color-secondary-dark)',
  danger: '#b91c1c',
}

export const couleurDuType = (types: string[], type: string) =>
  COULEURS_TONS[tonDuType(types, type)]
