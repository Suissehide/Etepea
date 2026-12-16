import Boom from '@hapi/boom'

import type { Prisma } from '../../generated/client'
import { CLINICAL_FIELDS } from './clinical-fields'

export const SERVICE_FIELD_TYPES = [
  'text',
  'longtext',
  'number',
  'date',
  'choice',
  'multichoice',
  'boolean',
] as const
export type ServiceFieldType = (typeof SERVICE_FIELD_TYPES)[number]

export const CATEGORY_DATE_FIELDS = ['entryDate', 'exitDate'] as const
export type CategoryDateField = (typeof CATEGORY_DATE_FIELDS)[number]

export const BUILT_IN_CATEGORIES = ['identity', 'profile'] as const
export type BuiltInCategory = (typeof BUILT_IN_CATEGORIES)[number]

// Champs natifs (colonnes de Patient et du sous-dossier), à leur place par défaut ; ils se déplacent d'un onglet à l'autre.
export const BUILT_IN_FIELDS: Record<BuiltInCategory, readonly string[]> = {
  identity: [
    'lastName',
    'firstName',
    'gender',
    'birthDate',
    'phone1',
    'phone2',
    'email',
    'referringCaregiver',
    'notes',
  ],
  profile: ['distance', 'educationLevel', 'occupation', 'currentActivity'],
}

// Les deux dates du sous-dossier sont aussi des champs natifs : chacune naît en tête de l'onglet qui porte sa `dateField`.
export const BUILT_IN_FIELD_KEYS = [
  ...Object.values(BUILT_IN_FIELDS).flat(),
  ...CATEGORY_DATE_FIELDS,
]

// Les seuls champs natifs qu'on ne peut pas retirer de la fiche : nom et prénom (exigés à la création), date de naissance (repérage des doublons),
// dates d'entrée et de sortie (indicateurs, notifications et liste des patients s'appuient dessus).
export const REQUIRED_BUILT_IN_FIELDS: ReadonlySet<string> = new Set([
  'lastName',
  'firstName',
  'birthDate',
  'entryDate',
  'exitDate',
])

const defaultBuiltInOrder = (builtIn: BuiltInCategory) =>
  Object.fromEntries(BUILT_IN_FIELDS[builtIn].map((key, i) => [key, i]))

export type DefaultCategory = {
  label: string
  order: number
  dateField: CategoryDateField | null
  builtIn: BuiltInCategory | null
  builtInOrder?: Record<string, number>
}

// Catégories que tout service possède, posées par les migrations service_field_categories, onglets_fixes_configurables et dates_champs_natifs.
export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  {
    label: 'Informations générales',
    order: 0,
    dateField: null,
    builtIn: 'identity',
    builtInOrder: defaultBuiltInOrder('identity'),
  },
  {
    label: 'Profil & Contexte',
    order: 1,
    dateField: null,
    builtIn: 'profile',
    builtInOrder: defaultBuiltInOrder('profile'),
  },
  {
    label: 'Parcours & Inclusion',
    order: 2,
    dateField: 'entryDate',
    builtIn: null,
    builtInOrder: { entryDate: 0 },
  },
  {
    label: 'Sortie & Bilan',
    order: 3,
    dateField: 'exitDate',
    builtIn: null,
    builtInOrder: { exitDate: 0 },
  },
]

export const builtInOrderOf = (category: {
  builtInOrder: unknown
}): Record<string, number> =>
  (category.builtInOrder ?? {}) as Record<string, number>

export const builtInFullWidthOf = (category: {
  builtInFullWidth: unknown
}): Record<string, boolean> =>
  (category.builtInFullWidth ?? {}) as Record<string, boolean>

// Rang suivant dans une catégorie, après ses champs (supprimés compris) et ses champs natifs.
export const nextFieldOrder = (
  category: { id: string; builtInOrder: unknown },
  fields: { categoryId: string; order: number }[],
): number =>
  Math.max(
    -1,
    ...fields.filter((f) => f.categoryId === category.id).map((f) => f.order),
    ...Object.values(builtInOrderOf(category)),
  ) + 1

// Vrai si `ids` decrit EXACTEMENT `reference` : memes elements, aucun oubli, aucun doublon.
//
// LA DERNIERE CONDITION A ETE AJOUTEE APRES COUP, et le commentaire d'origine promettait deja
// ce qu'elle apporte : sans elle la fonction comparait des ENSEMBLES, donc `['a','b','b']`
// contre `['a','b']` lui convenait. Les cinq appelants ecrivent `sortOrder: index` dans
// l'ordre recu — un doublon donnait donc son DERNIER rang a l'element repete, et laissait un
// trou dans la suite. Aucun ecran n'envoie ca (tous construisent la liste par `splice` sur
// leur propre tableau), mais un commentaire faux sur un utilitaire partage par cinq
// reordonnancements est pire que le defaut lui-meme.
export const sameIds = (reference: string[], ids: string[]): boolean => {
  const refSet = new Set(reference)
  const idSet = new Set(ids)
  return (
    refSet.size === reference.length &&
    idSet.size === ids.length &&
    refSet.size === idSet.size &&
    [...refSet].every((id) => idSet.has(id))
  )
}

export type FieldValues = Record<string, unknown>

export type FieldDefinitionForValidation = {
  key: string
  type: ServiceFieldType
  clinical: boolean
  // Absent : non obligatoire (définitions construites hors base, imports).
  required?: boolean
  archivedAt: Date | null
  choices: { key: string; archivedAt: Date | null }[]
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

// Refuse aussi un jour qui n'existe pas (2026-02-30), que Date reporterait au mois suivant.
export const isIsoDay = (value: unknown): boolean => {
  if (typeof value !== 'string' || !ISO_DAY.test(value)) {
    return false
  }
  const day = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value)
}

// Un choix archivé reste acceptable s'il est déjà la valeur en base : réenregistrer un vieux dossier ne doit pas échouer.
const isUsableChoice = (
  def: FieldDefinitionForValidation,
  key: unknown,
  previous: unknown,
): boolean => {
  const choice = def.choices.find((c) => c.key === key)
  if (!choice) {
    return false
  }
  if (choice.archivedAt === null) {
    return true
  }
  return Array.isArray(previous) ? previous.includes(key) : previous === key
}

const VALIDATORS: Record<
  ServiceFieldType,
  (
    value: unknown,
    def: FieldDefinitionForValidation,
    previous: unknown,
  ) => boolean
> = {
  text: (v) => typeof v === 'string',
  longtext: (v) => typeof v === 'string',
  number: (v) => typeof v === 'number' && Number.isFinite(v),
  date: isIsoDay,
  boolean: (v) => typeof v === 'boolean',
  choice: (v, def, previous) => isUsableChoice(def, v, previous),
  multichoice: (v, def, previous) =>
    Array.isArray(v) &&
    new Set(v).size === v.length &&
    v.every((k) => isUsableChoice(def, k, previous)),
}

const isEmpty = (value: unknown): boolean =>
  value === null ||
  value === undefined ||
  value === '' ||
  (Array.isArray(value) && value.length === 0)

// Applique un correctif partiel : clé présente = remplacée, vide = effacée, clé absente = inchangée.
export const mergeFieldPatch = (
  definitions: readonly FieldDefinitionForValidation[],
  current: FieldValues,
  patch: Record<string, unknown>,
  clinical: boolean,
): FieldValues => {
  const byKey = new Map(definitions.map((d) => [d.key, d]))
  const next: FieldValues = { ...current }
  for (const [key, value] of Object.entries(patch)) {
    const def = byKey.get(key)
    if (!def) {
      throw Boom.badRequest(`Champ inconnu : ${key}`)
    }
    if (def.archivedAt !== null) {
      throw Boom.badRequest(`Champ archivé : ${key}`)
    }
    if (def.clinical !== clinical) {
      throw Boom.badRequest(
        `Champ rangé dans la mauvaise colonne (clinique) : ${key}`,
      )
    }
    if (isEmpty(value)) {
      if (def.required) {
        throw Boom.badRequest(`Champ obligatoire : ${key}`)
      }
      delete next[key]
      continue
    }
    if (!VALIDATORS[def.type](value, def, current[key])) {
      throw Boom.badRequest(`Valeur invalide pour ${key}`)
    }
    next[key] = value
  }
  return next
}

const words = (label: string): string[] =>
  label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)

const withSuffix = (
  base: string,
  taken: ReadonlySet<string>,
  sep: string,
): string => {
  if (!taken.has(base)) {
    return base
  }
  let n = 2
  while (taken.has(`${base}${sep}${n}`)) {
    n++
  }
  return `${base}${sep}${n}`
}

// Cles qu'une cle de champ generee ne doit jamais prendre : les champs cliniques filtres par
// nom (`CLINICAL_FIELDS`), les id de colonnes fixes du tableau patient
// (soignant/src/columns/patient.column.tsx) et les noms qui resolvent a travers `obj[key]` sur
// n'importe quel objet JS (prototype d'Object).
export const RESERVED_FIELD_KEYS: ReadonlySet<string> = new Set([
  ...CLINICAL_FIELDS,
  'actions',
  ...BUILT_IN_FIELD_KEYS,
  'entryDate',
  'exitDate',
  'pathwayTemplateTags',
  'enrollmentAlert',
  'constructor',
  'toString',
  'valueOf',
  'hasOwnProperty',
  '__proto__',
  'isPrototypeOf',
  'propertyIsEnumerable',
  'toLocaleString',
])

export const fieldKeyFromLabel = (
  label: string,
  taken: ReadonlySet<string>,
): string => {
  const camel = words(label)
    .map((w, i) =>
      i === 0
        ? w.toLowerCase()
        : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(),
    )
    .join('')
  const base =
    camel === ''
      ? 'champ'
      : /^[0-9]/.test(camel)
        ? `champ${camel.charAt(0).toUpperCase()}${camel.slice(1)}`
        : camel
  return withSuffix(base, taken, '')
}

export const choiceKeyFromLabel = (
  label: string,
  taken: ReadonlySet<string>,
): string => {
  const base = words(label).join('_').toUpperCase() || 'CHOIX'
  return withSuffix(base, taken, '_')
}

// Lit une valeur texte d'une colonne JSON de valeurs ; null si absente ou d'un autre type.
export const readChoice = (values: unknown, key: string): string | null => {
  if (typeof values !== 'object' || values === null || Array.isArray(values)) {
    return null
  }
  const value: unknown = Reflect.get(values, key)
  return typeof value === 'string' ? value : null
}

// Lit une colonne JSON de valeurs ; {} si elle n'est pas un objet.
export const asValues = (json: unknown): FieldValues =>
  typeof json === 'object' && json !== null && !Array.isArray(json)
    ? { ...json }
    : {}

const isJsonValue = (value: unknown): value is Prisma.JsonValue =>
  value === null ||
  typeof value === 'string' ||
  typeof value === 'boolean' ||
  (typeof value === 'number' && Number.isFinite(value)) ||
  (Array.isArray(value) && value.every(isJsonValue)) ||
  (typeof value === 'object' && Object.values(value).every(isJsonValue))

// Type les valeurs fusionnées pour Prisma ; elles sont déjà validées, rien n'est écarté en pratique.
export const toJsonObject = (values: FieldValues): Prisma.JsonObject =>
  Object.fromEntries(
    Object.entries(values).filter(
      (entry): entry is [string, Prisma.JsonValue] => isJsonValue(entry[1]),
    ),
  )

export const asFieldType = (type: string): ServiceFieldType | undefined =>
  SERVICE_FIELD_TYPES.find((t) => t === type)
