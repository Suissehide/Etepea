import crypto from 'node:crypto'
import { promisify } from 'node:util'

// Paramètres PBKDF2 alignés sur les recommandations OWASP (SHA-512).
// L'ancien coût (1000) reste accepté en lecture, puis ré-haché à la connexion (AuthDomain.signIn).
const KEY_LENGTH = 64
const DIGEST = 'sha512'
const CURRENT_ITERATIONS = 210_000
const LEGACY_ITERATIONS = 1000

function derive(password: string, salt: string, iterations: number): Buffer {
  return crypto.pbkdf2Sync(password, salt, iterations, KEY_LENGTH, DIGEST)
}

// Asynchrone sur le chemin de connexion : 210 000 itérations bloqueraient la boucle ~100 ms.
const deriveAsync = promisify(crypto.pbkdf2)

function safeEqualHex(candidate: Buffer, expectedHex: string): boolean {
  const expected = Buffer.from(expectedHex, 'hex')
  if (expected.length !== candidate.length) {
    return false
  }
  return crypto.timingSafeEqual(candidate, expected)
}

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = derive(password, salt, CURRENT_ITERATIONS).toString('hex')

  return { hash, salt }
}

// `'legacy'` : bon mot de passe, mais haché au coût historique, à ré-hacher par l'appelant.
export async function verifyPassword({
  password,
  salt,
  hash,
}: {
  password: string
  salt: string
  hash: string
}): Promise<false | 'current' | 'legacy'> {
  const current = await deriveAsync(
    password,
    salt,
    CURRENT_ITERATIONS,
    KEY_LENGTH,
    DIGEST,
  )
  if (safeEqualHex(current, hash)) {
    return 'current'
  }
  const legacy = await deriveAsync(
    password,
    salt,
    LEGACY_ITERATIONS,
    KEY_LENGTH,
    DIGEST,
  )
  return safeEqualHex(legacy, hash) ? 'legacy' : false
}

// Jeton aléatoire encodé en base64url (URL-safe, sans padding) : sert de jeton d'accès (lien de
// première connexion / réinitialisation). Le jeton lui-même n'est JAMAIS
// stocké ; seule son empreinte (`sha256Hex`, ci-dessous) rejoint la base.
export function randomToken(byteLength: number): string {
  return crypto.randomBytes(byteLength).toString('base64url')
}

// Empreinte d'un jeton d'accès : irréversible, c'est elle que la table `AccessLink` stocke — la
// table ne doit jamais suffire à fabriquer un accès (voir prisma/schema.prisma, modèle
// `AccessLink`).
export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex')
}
