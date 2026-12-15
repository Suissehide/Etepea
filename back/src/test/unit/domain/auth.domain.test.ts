import { pbkdf2Sync } from 'node:crypto'
import Boom from '@hapi/boom'

import { AuthDomain } from '../../../main/domain/auth.domain'
import type { IocContainer } from '../../../main/types/application/ioc'
import type {
  UserCreateEntityRepo,
  UserEntityRepo,
  UserWithMemberships,
} from '../../../main/types/infra/orm/repositories/user.repository.interface'
import { generateJwt } from '../../../main/utils/auth-helper'
import { hashPassword, verifyPassword } from '../../../main/utils/hash'

// On garde l'implémentation réelle (le test dépend de son comportement),
// mais `verifyPassword` devient un jest.fn espionnable : SWC compile les
// exports en propriétés non reconfigurables, ce que `jest.spyOn` refuse sur
// le module réel.
jest.mock('../../../main/utils/hash', () => {
  const actual: typeof import('../../../main/utils/hash') = jest.requireActual(
    '../../../main/utils/hash',
  )
  return {
    ...actual,
    verifyPassword: jest.fn(actual.verifyPassword),
  }
})

// Repository factice : un seul utilisateur connu, pour vérifier que
// `signIn` ne distingue plus « adresse inconnue » de « mot de passe faux ».
const KNOWN_EMAIL = 'known@medisync.fr'
const KNOWN_PASSWORD = 'correct-horse-battery-staple'
const { hash, salt } = hashPassword(KNOWN_PASSWORD)

const buildKnownUser = (
  overrides: Partial<UserEntityRepo> = {},
): UserEntityRepo => ({
  id: 'u1',
  email: KNOWN_EMAIL,
  password: hash,
  salt,
  firstName: 'A',
  lastName: 'B',
  isSuperAdmin: false,
  deactivatedAt: null,
  lastLoginAt: null,
  notificationPrefs: {},
  tokenVersion: 0,
  ...overrides,
})

const withMemberships = (user: UserEntityRepo): UserWithMemberships => ({
  ...user,
  establishmentMemberships: [],
})

const buildDomain = (knownUser: UserEntityRepo = buildKnownUser()) => {
  const findByEmailCalls: string[] = []

  const userRepository = {
    findByID: (userID: string) => {
      if (userID !== knownUser.id) {
        throw Boom.notFound('User not found')
      }
      return Promise.resolve(withMemberships(knownUser))
    },
    findByEmail: (email: string) => {
      findByEmailCalls.push(email)
      if (email !== knownUser.email) {
        return Promise.reject(Boom.notFound('User not found'))
      }
      return Promise.resolve(knownUser)
    },
    create: (_user: UserCreateEntityRepo) => Promise.resolve(knownUser),
    updateProfile: () => Promise.resolve(knownUser),
    updatePassword: jest.fn(() => Promise.resolve()),
    revokeSessions: jest.fn(() => Promise.resolve()),
    setDeactivated: () => Promise.resolve(knownUser),
    recordLogin: () => Promise.resolve(),
  }

  const config = {
    jwtSecret: 'test-secret',
    jwtRefreshSecret: 'test-refresh-secret',
    jwtExpiresIn: '15m',
    jwtRefreshExpiresIn: '7d',
  }

  const logger = {
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    trace: jest.fn(),
    warn: jest.fn(),
  }

  // `AuthDomain` consulte les octrois vivants de l'utilisateur à chaque
  // connexion/rafraîchissement (`toMeResponse` en a besoin pour l'arbre effectif). Aucun octroi
  // ici, sans rapport avec ce que ce fichier éprouve (la non-énumération des comptes).
  const accessGrantRepository = { findForUser: () => Promise.resolve([]) }

  const domain = new AuthDomain({
    userRepository,
    accessGrantRepository,
    config,
    logger,
  } as unknown as IocContainer)

  return { domain, findByEmailCalls, userRepository, config }
}

describe('AuthDomain.signIn — non-énumération des comptes', () => {
  it('refuse une adresse inconnue avec la meme erreur 401 qu un mot de passe faux', async () => {
    const { domain } = buildDomain()

    await expect(
      domain.signIn('unknown@medisync.fr', 'whatever-password'),
    ).rejects.toMatchObject({
      output: { statusCode: 401 },
      message: 'Invalid email or password',
    })
  })

  it('refuse un mot de passe errone avec la meme erreur 401', async () => {
    const { domain } = buildDomain()

    await expect(
      domain.signIn(KNOWN_EMAIL, 'wrong-password'),
    ).rejects.toMatchObject({
      output: { statusCode: 401 },
      message: 'Invalid email or password',
    })
  })

  it('execute reellement la verification du mot de passe quand l utilisateur n existe pas', async () => {
    const { domain } = buildDomain()
    const verifyPasswordMock = jest.mocked(verifyPassword)
    verifyPasswordMock.mockClear()

    await domain
      .signIn('unknown@medisync.fr', 'whatever-password')
      .catch(() => undefined)

    // La vérification à vide doit réellement s'exécuter (pas de court-circuit
    // sur `!user`) : c'est elle qui égalise le coût des deux chemins.
    expect(verifyPasswordMock).toHaveBeenCalledTimes(1)
    expect(verifyPasswordMock).toHaveBeenCalledWith(
      expect.objectContaining({ password: 'whatever-password' }),
    )
  })

  it('accepte un mot de passe correct pour un compte actif et renvoie le tableau de bord', async () => {
    const { domain } = buildDomain()

    const result = await domain.signIn(KNOWN_EMAIL, KNOWN_PASSWORD)

    expect(result.me.id).toBe('u1')
    expect(result.accessToken).toEqual(expect.any(String))
    expect(result.refreshToken).toEqual(expect.any(String))
  })

  it('refuse un compte desactive meme avec le bon mot de passe', async () => {
    const { domain } = buildDomain(
      buildKnownUser({ deactivatedAt: new Date() }),
    )

    await expect(
      domain.signIn(KNOWN_EMAIL, KNOWN_PASSWORD),
    ).rejects.toMatchObject({
      output: { statusCode: 401 },
      message: 'Account deactivated',
    })
  })
})

describe('AuthDomain — révocation des sessions', () => {
  it('refuse un jeton de rafraîchissement émis avant la dernière révocation', async () => {
    const { domain, config } = buildDomain(buildKnownUser({ tokenVersion: 2 }))
    const ancien = generateJwt({ userID: 'u1', tv: 1 }, config.jwtRefreshSecret)

    await expect(domain.refresh(ancien)).rejects.toMatchObject({
      output: { statusCode: 401 },
    })
  })

  it('lit un jeton sans version comme la version 0', async () => {
    const { domain, config } = buildDomain()
    const sansVersion = generateJwt({ userID: 'u1' }, config.jwtRefreshSecret)

    await expect(domain.refresh(sansVersion)).resolves.toMatchObject({
      me: { id: 'u1' },
    })
  })

  it('la déconnexion révoque les sessions du compte du jeton', async () => {
    const { domain, config, userRepository } = buildDomain()
    const jeton = generateJwt({ userID: 'u1', tv: 0 }, config.jwtRefreshSecret)

    await domain.signOut(jeton)

    expect(userRepository.revokeSessions).toHaveBeenCalledWith('u1')
  })

  it('la déconnexion sans jeton valide ne révoque rien et ne lève pas', async () => {
    const { domain, userRepository } = buildDomain()

    await expect(domain.signOut('pas-un-jeton')).resolves.toEqual({
      success: true,
    })
    expect(userRepository.revokeSessions).not.toHaveBeenCalled()
  })
})

describe('AuthDomain.signIn — ré-hachage des mots de passe historiques', () => {
  it('ré-hache un mot de passe au coût historique, sans révoquer les sessions', async () => {
    const legacySalt = 'sel-historique'
    const legacyHash = pbkdf2Sync(
      KNOWN_PASSWORD,
      legacySalt,
      1000,
      64,
      'sha512',
    ).toString('hex')
    const { domain, userRepository } = buildDomain(
      buildKnownUser({ password: legacyHash, salt: legacySalt }),
    )

    await domain.signIn(KNOWN_EMAIL, KNOWN_PASSWORD)

    expect(userRepository.updatePassword).toHaveBeenCalledWith(
      'u1',
      KNOWN_PASSWORD,
      { revoke: false },
    )
  })

  it('ne ré-hache pas un mot de passe déjà au coût courant', async () => {
    const { domain, userRepository } = buildDomain()

    await domain.signIn(KNOWN_EMAIL, KNOWN_PASSWORD)

    expect(userRepository.updatePassword).not.toHaveBeenCalled()
  })
})

describe('AuthDomain — « Rester connecté »', () => {
  const lire = (jeton: string) =>
    JSON.parse(Buffer.from(jeton.split('.')[1] ?? '', 'base64url').toString())
  const jours = (p: { iat: number; exp: number }) => (p.exp - p.iat) / 86400

  it('sans la case, le jeton de renouvellement garde la durée configurée', async () => {
    const { domain } = buildDomain()

    const session = await domain.signIn(KNOWN_EMAIL, KNOWN_PASSWORD)

    expect(session.remember).toBe(false)
    const jeton = lire(session.refreshToken)
    expect(jeton.rm).toBeUndefined()
    expect(jours(jeton)).toBe(7)
  })

  it('avec la case, le jeton dure 30 jours et le dit', async () => {
    const { domain } = buildDomain()

    const session = await domain.signIn(KNOWN_EMAIL, KNOWN_PASSWORD, true)

    expect(session.remember).toBe(true)
    const jeton = lire(session.refreshToken)
    expect(jeton.rm).toBe(true)
    expect(jours(jeton)).toBe(30)
  })

  it('le renouvellement garde le choix fait à la connexion', async () => {
    const { domain, config } = buildDomain()
    const garde = generateJwt(
      { userID: 'u1', tv: 0, rm: true },
      config.jwtRefreshSecret,
    )
    const simple = generateJwt({ userID: 'u1', tv: 0 }, config.jwtRefreshSecret)

    const avec = await domain.refresh(garde)
    const sans = await domain.refresh(simple)

    expect(avec.remember).toBe(true)
    expect(lire(avec.refreshToken).rm).toBe(true)
    expect(sans.remember).toBe(false)
    expect(lire(sans.refreshToken).rm).toBeUndefined()
  })
})
