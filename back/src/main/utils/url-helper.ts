import { posix } from 'node:path'

export const toLocalhostIfLinux = (address: string): string =>
  process.platform === 'linux'
    ? address.replace('127.0.0.1', 'localhost').replace('0.0.0.0', 'localhost')
    : address

// Préfixes après lesquels aucun segment n'est légitime : un jeton glissé dans le chemin serait sinon
// recopié dans le 404 et les journaux. Liste fermée (access-link-token-leak.test.ts).
const NO_SUFFIX_PATH_PREFIXES: readonly string[] = ['/auth/access-link/consume']

// Comparaison sur une forme normalisée : décodage répété, retrait des caractères invisibles,
// `posix.normalize`, retrait d'un paramètre matriciel, casse ignorée. Un décodage impossible garde
// la chaîne : une fonction de journalisation ne doit pas lever.
const MAX_DECODE_PASSES = 5

// Construit par `new RegExp` pour ne pas écrire de caractère de contrôle dans le source.
const INVISIBLE_OR_BLANK_CHARS_PATTERN = ' |\\t|\\u0000|\\u200b'
const INVISIBLE_OR_BLANK_CHARS_REGEX = new RegExp(
  INVISIBLE_OR_BLANK_CHARS_PATTERN,
  'g',
)

const decodeRepeatedly = (value: string): string => {
  let current = value
  for (let pass = 0; pass < MAX_DECODE_PASSES; pass += 1) {
    let decoded: string
    try {
      decoded = decodeURIComponent(current)
    } catch {
      return current
    }
    if (decoded === current) {
      return current
    }
    current = decoded
  }
  return current
}

const normalizeForSensitivePrefixMatch = (path: string): string => {
  const decoded = decodeRepeatedly(path)
  const withoutInvisibleChars = decoded.replace(
    INVISIBLE_OR_BLANK_CHARS_REGEX,
    '',
  )
  const withoutDotSegments = posix.normalize(withoutInvisibleChars)
  return withoutDotSegments.replace(/;[^/]*/g, '').toLowerCase()
}

const truncateAtSensitivePrefix = (path: string): string => {
  const normalized = normalizeForSensitivePrefixMatch(path)
  const prefix = NO_SUFFIX_PATH_PREFIXES.find(
    (candidate) =>
      normalized === candidate || normalized.startsWith(`${candidate}/`),
  )
  return prefix ?? path
}

// Retire la chaîne de requête avant de journaliser : `?search=` peut porter un nom de patient.
// Puis tronque aux préfixes sensibles.
export const pathWithoutQuery = (url: string): string =>
  truncateAtSensitivePrefix(url.split('?')[0] ?? url)
