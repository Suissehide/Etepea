import Boom from '@hapi/boom'

import type { Config } from '../types/application/config'
import type { IocContainer } from '../types/application/ioc'
import type {
  AuthDomainInterface,
  SignInResponse,
  SignOutResponse,
} from '../types/domain/auth.domain.interface'
import type { AccessGrantRepositoryInterface } from '../types/infra/orm/repositories/accessGrant.repository.interface'
import type { UserRepositoryInterface } from '../types/infra/orm/repositories/user.repository.interface'
import type { JwtPayload } from '../types/interfaces/http/fastify/plugins/jwt.plugin'
import type { Logger } from '../types/utils/logger'
import { generateJwt, verifyJwt } from '../utils/auth-helper'
import { verifyPassword } from '../utils/hash'
import { toMeResponse } from '../utils/me-mapper'
import { liveGrantsForUser } from './accessGrant.domain'

// Durée de la session quand l'utilisateur coche « Rester connecté ».
export const DUREE_RESTER_CONNECTE = '30d'

const isNotFound = (error: unknown): boolean =>
  Boom.isBoom(error) && error.output.statusCode === 404

class AuthDomain implements AuthDomainInterface {
  private readonly logger: Logger
  private readonly userRepository: UserRepositoryInterface
  private readonly accessGrantRepository: AccessGrantRepositoryInterface
  private readonly config: Config

  // Constantes pour éviter les timing attacks
  private readonly DUMMY_SALT = '$2b$10$dummysaltfordummyhash'
  private readonly DUMMY_HASH =
    '$2b$10$dummysaltfordummyhash.dummyhashdummyhashdummyhash'

  constructor({
    userRepository,
    accessGrantRepository,
    config,
    logger,
  }: IocContainer) {
    this.userRepository = userRepository
    this.accessGrantRepository = accessGrantRepository
    this.config = config
    this.logger = logger
  }

  private generateTokens(
    userID: string,
    tokenVersion: number,
    remember: boolean,
  ): {
    accessToken: string
    refreshToken: string
  } {
    const { jwtSecret, jwtRefreshSecret, jwtExpiresIn, jwtRefreshExpiresIn } =
      this.config

    return {
      accessToken: generateJwt({ userID, tv: tokenVersion }, jwtSecret, {
        expiresIn: jwtExpiresIn,
      }),
      refreshToken: generateJwt(
        { userID, tv: tokenVersion, ...(remember ? { rm: true } : {}) },
        jwtRefreshSecret,
        {
          expiresIn: remember ? DUREE_RESTER_CONNECTE : jwtRefreshExpiresIn,
        },
      ),
    }
  }

  async signIn(
    email: string,
    password: string,
    remember = false,
  ): Promise<SignInResponse> {
    // Adresse inconnue : le 404 de `findByEmail` devient `null`, comme dans `refresh`.
    const user = await this.userRepository
      .findByEmail(email)
      .catch((err: unknown) => {
        if (isNotFound(err)) {
          return null
        }
        throw err
      })

    // Toujours vérifier le mot de passe, même sans utilisateur : même durée et même erreur (timing attacks).
    const isValidPassword = await verifyPassword({
      password,
      salt: user?.salt ?? this.DUMMY_SALT,
      hash: user?.password ?? this.DUMMY_HASH,
    })

    if (!user || !isValidPassword) {
      this.logger.warn(`Failed login attempt for email: ${email}`)
      throw Boom.unauthorized('Invalid email or password')
    }

    // Ce contrôle n'intervient qu'une fois le mot de passe vérifié : il ne
    // révèle donc rien à quiconque ne connaît pas déjà les identifiants
    // valides, et ne rouvre pas la fuite corrigée ci-dessus.
    if (user.deactivatedAt) {
      throw Boom.unauthorized('Account deactivated')
    }

    // Après vérification du secret seulement, jamais sur `refresh`.
    await this.userRepository.recordLogin(user.id, new Date())
    if (isValidPassword === 'legacy') {
      await this.userRepository.updatePassword(user.id, password, {
        revoke: false,
      })
    }

    const full = await this.userRepository.findByID(user.id)
    const grants = await liveGrantsForUser(user.id, this.accessGrantRepository)
    const { accessToken, refreshToken } = this.generateTokens(
      user.id,
      full.tokenVersion,
      remember,
    )

    return {
      accessToken,
      refreshToken,
      remember,
      me: toMeResponse(full, grants, new Date()),
    }
  }

  async refresh(currentRefreshToken: string): Promise<SignInResponse> {
    const { jwtRefreshSecret } = this.config

    let payload: JwtPayload
    try {
      payload = verifyJwt<JwtPayload>(currentRefreshToken, jwtRefreshSecret)
    } catch (err) {
      this.logger.warn(`Refresh token invalid or expired: ${err}`)
      throw Boom.unauthorized('Invalid refresh token')
    }
    // Un jeton de l'espace patient n'ouvre jamais une session soignant.
    if ('aud' in payload) {
      throw Boom.unauthorized('Invalid refresh token')
    }

    // findByID lève un 404 quand le compte a disparu ; ici c'est le jeton qui
    // n'est plus valide, pas une ressource manquante.
    const user = await this.userRepository
      .findByID(payload.userID)
      .catch((err: unknown) => {
        if (isNotFound(err)) {
          return null
        }
        throw err
      })
    if (!user) {
      this.logger.warn('User not found for this refresh token')
      throw Boom.unauthorized('Invalid refresh token')
    }

    if (user.deactivatedAt) {
      throw Boom.unauthorized('Account deactivated')
    }

    // Session révoquée (déconnexion, nouveau mot de passe) depuis l'émission du jeton.
    if ((payload.tv ?? 0) !== user.tokenVersion) {
      throw Boom.unauthorized('Invalid refresh token')
    }

    const grants = await liveGrantsForUser(user.id, this.accessGrantRepository)
    // Le choix « Rester connecté » suit la session à chaque renouvellement.
    const remember = payload.rm === true
    const { accessToken, refreshToken } = this.generateTokens(
      user.id,
      user.tokenVersion,
      remember,
    )

    return {
      accessToken,
      refreshToken,
      remember,
      me: toMeResponse(user, grants, new Date()),
    }
  }

  // Révoque toutes les sessions du compte : sans registre des sessions, pas de révocation à l'unité.
  async signOut(refreshToken: string | undefined): Promise<SignOutResponse> {
    if (refreshToken) {
      try {
        const { userID } = verifyJwt<JwtPayload>(
          refreshToken,
          this.config.jwtRefreshSecret,
        )
        await this.userRepository.revokeSessions(userID)
      } catch {
        // Jeton expiré, invalide ou compte disparu : rien à révoquer.
      }
    }
    return { success: true }
  }
}

export { AuthDomain }
