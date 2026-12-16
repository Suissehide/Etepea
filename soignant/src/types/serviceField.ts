export type ServiceFieldType =
  | 'text'
  | 'longtext'
  | 'number'
  | 'date'
  | 'choice'
  | 'multichoice'
  | 'boolean'

export type ServiceFieldCategory = {
  id: string
  label: string
  order: number
  dateField: 'entryDate' | 'exitDate' | null
  builtIn: 'identity' | 'profile' | null
  builtInOrder: Record<string, number> | null
  // Largeur des champs natifs ; absent = selon le type (voir pleineLargeur).
  builtInFullWidth?: Record<string, boolean> | null
  archived: boolean
}

export type ServiceFieldChoice = {
  id: string
  key: string
  label: string
  order: number
  archived: boolean
}

export type ServiceField = {
  id: string
  key: string
  label: string
  type: ServiceFieldType
  categoryId: string
  order: number
  clinical: boolean
  // Obligatoire : la fiche ne s'enregistre pas tant qu'il est vide.
  required?: boolean
  // Pleine largeur sur la fiche ; null = selon le type (voir pleineLargeur).
  fullWidth?: boolean | null
  unit: string | null
  archived: boolean
  choices: ServiceFieldChoice[]
}

export type FieldValues = Record<string, unknown>

export type CreateServiceFieldParams = {
  label: string
  type: ServiceFieldType
  categoryId: string
  clinical?: boolean
  required?: boolean
  unit?: string | null
  choices?: string[]
}

export type UpdateServiceFieldParams = {
  id: string
  label?: string
  unit?: string | null
  required?: boolean
  fullWidth?: boolean | null
  archived?: boolean
  categoryId?: string
}

export type CreateServiceFieldChoiceParams = { fieldID: string; label: string }

export type UpdateServiceFieldChoiceParams = {
  fieldID: string
  choiceID: string
  label?: string
  archived?: boolean
}

export type ReorderServiceFieldsParams = {
  categoryId: string
  ids: string[]
}

export type UpdateServiceFieldCategoryParams = {
  id: string
  label?: string
  archived?: boolean
}

export type ReorderServiceFieldChoicesParams = {
  fieldID: string
  ids: string[]
}
