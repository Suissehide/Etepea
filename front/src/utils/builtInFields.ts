import type {
  ServiceField,
  ServiceFieldCategory,
} from '../types/serviceField.ts'

// Champs natifs (colonnes de `Patient` et du sous-dossier), libellés figés.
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

// Date fixe d'un onglet de parcours : toujours en tête de l'onglet, ni déplaçable ni supprimable.
export const DATE_FIELD_LABELS: Record<'entryDate' | 'exitDate', string> = {
  entryDate: "Date d'entrée",
  exitDate: 'Date de sortie',
}

// Onglet fixe où un champ natif retiré revient quand on le restaure.
export const BUILT_IN_HOME: Record<string, 'identity' | 'profile'> = {
  lastName: 'identity',
  firstName: 'identity',
  gender: 'identity',
  birthDate: 'identity',
  phone1: 'identity',
  phone2: 'identity',
  email: 'identity',
  referringCaregiver: 'identity',
  notes: 'identity',
  distance: 'profile',
  educationLevel: 'profile',
  occupation: 'profile',
  currentActivity: 'profile',
}

// Miroir de REQUIRED_BUILT_IN_FIELDS (back) : ces champs se déplacent mais ne se retirent pas.
export const REQUIRED_BUILT_IN_FIELDS: ReadonlySet<string> = new Set([
  'lastName',
  'firstName',
  'birthDate',
])

// Champs natifs retirés de la fiche : présents dans aucun onglet.
export const hiddenBuiltIns = (categories: ServiceFieldCategory[]) => {
  const placed = new Set(
    categories.flatMap((c) => Object.keys(c.builtInOrder ?? {})),
  )
  return Object.keys(BUILT_IN_HOME).filter((key) => !placed.has(key))
}

// Onglets d'un formulaire patient : actifs, avec une date, un champ natif ou un champ visible ; triés.
export const formCategories = (
  categories: ServiceFieldCategory[],
  fields: ServiceField[],
  canReadClinical: boolean,
) =>
  categories
    .filter(
      (c) =>
        !c.archived &&
        (c.dateField !== null ||
          c.builtIn !== null ||
          Object.keys(c.builtInOrder ?? {}).length > 0 ||
          fields.some(
            (f) =>
              f.categoryId === c.id &&
              !f.archived &&
              (canReadClinical || !f.clinical),
          )),
    )
    .sort((a, b) => a.order - b.order)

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
