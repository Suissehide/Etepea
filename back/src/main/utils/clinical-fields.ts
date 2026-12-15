// Champs réservés à `clinical:read` : notes, details, clinicalData (sous-dossier de service) et
// transmissionNotes (AppointmentPatient). Un test vérifie qu'aucun autre modèle ne porte ces noms.
export const CLINICAL_FIELDS: readonly string[] = [
  'notes',
  'details',
  'transmissionNotes',
  'clinicalData',
  'education',
]

const CLINICAL_FIELD_SET: ReadonlySet<string> = new Set(CLINICAL_FIELDS)

// Objets simples seulement : recopier une instance la dégraderait pour les seuls rôles sans clinique.
const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

// Copie sans les champs cliniques, à toute profondeur, sans muter l'entrée. En entrée, retirer la clé
// laisse la colonne inchangée (Prisma ignore `undefined`).
export const withoutClinicalFields = <T>(payload: T): T => {
  if (Array.isArray(payload)) {
    return payload.map((item) => withoutClinicalFields(item)) as unknown as T
  }
  if (!isPlainObject(payload)) {
    return payload
  }
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(payload)) {
    if (CLINICAL_FIELD_SET.has(key)) {
      continue
    }
    result[key] = withoutClinicalFields(value)
  }
  return result as T
}
