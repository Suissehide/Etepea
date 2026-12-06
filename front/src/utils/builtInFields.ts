import type {
  ServiceField,
  ServiceFieldCategory,
} from '../types/serviceField.ts'

// Champs natifs des onglets fixes : verrouillés, seulement réordonnables dans leur onglet.
export const BUILT_IN_FIELD_LABELS: Record<string, string> = {
  lastName: 'Nom',
  firstName: 'Prénom',
  gender: 'Genre',
  birthDate: 'Date de naissance',
  phone1: 'Téléphone 1',
  phone2: 'Téléphone 2',
  email: 'Email',
  referringCaregiver: 'Soignant référent',
  notes: 'Notes',
  distance: "Distance d'habitation",
  educationLevel: "Niveau d'étude",
  occupation: 'Profession',
  currentActivity: 'Activité actuelle',
}

// Portés par le sous-dossier de service, les autres par `Patient`.
export const SERVICE_FILE_BUILT_INS: ReadonlySet<string> = new Set([
  'referringCaregiver',
  'notes',
])

export type CategoryItem = { id: string; order: number; field?: ServiceField }

// Champs natifs et configurables (supprimés compris) d'une catégorie, dans une seule suite d'ordre.
export const categoryItems = (
  category: ServiceFieldCategory,
  fields: ServiceField[],
): CategoryItem[] =>
  [
    ...Object.entries(category.builtInOrder ?? {}).map(([id, order]) => ({
      id,
      order,
    })),
    ...fields
      .filter((f) => f.categoryId === category.id)
      .map((f) => ({ id: f.id, order: f.order, field: f })),
  ].sort((a, b) => a.order - b.order)
