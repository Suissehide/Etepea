import Boom from '@hapi/boom'

import { invitationMail, passwordResetMail } from '../infra/mail/templates'
import type { IocContainer } from '../types/application/ioc'
import type {
  AccessLinkDomainInterface,
  InvitationLinkState,
} from '../types/domain/accessLink.domain.interface'
import type { MailerInterface } from '../types/infra/mail/mailer.interface'
import type { PrimaTransactionClient } from '../types/infra/orm/client'
import type { AccessLinkRepositoryInterface } from '../types/infra/orm/repositories/accessLink.repository.interface'
import type { UserRepositoryInterface } from '../types/infra/orm/repositories/user.repository.interface'
import { frontUrlFor } from '../utils/front-url'
import { randomToken, sha256Hex } from '../utils/hash'

// Invitation : trente jours. Mot de passe oublié : une heure.
const TOKEN_BYTES = 32
const INVITATION_VALIDITY_MS = 30 * 24 * 60 * 60 * 1000
const RESET_VALIDITY_MS = 60 * 60 * 1000
// Délai minimal entre deux renvois d'invitation : évite d'inonder la boîte de la personne.
const RESEND_COOLDOWN_MS = 5 * 60 * 1000

const INVALID_OR_EXPIRED = 'Invalid or expired access link'

class AccessLinkDomain implements AccessLinkDomainInterface {
  private readonly accessLinkRepository: AccessLinkRepositoryInterface
  private readonly userRepository: UserRepositoryInterface
  private readonly mailer: MailerInterface
  private readonly config: IocContainer['config']
  private readonly tenantContext: IocContainer['tenantContext']

  constructor({
    accessLinkRepository,
    userRepository,
    mailer,
    config,
    tenantContext,
  }: IocContainer) {
    this.accessLinkRepository = accessLinkRepository
    this.userRepository = userRepository
    this.mailer = mailer
    this.config = config
    this.tenantContext = tenantContext
  }

  private get frontUrl(): string {
    return frontUrlFor(this.config, this.tenantContext.requestOrigin())
  }

  // Le jeton part en FRAGMENT (`#`) : jamais envoyé au serveur par le navigateur, donc absent
  // des journaux d'accès et des en-têtes Referer.
  private linkFor(token: string): string {
    return `${this.frontUrl}/auth/access-link#${token}`
  }

  sendInvitation(params: {
    email: string
    token: string
    establishmentName?: string
    soignantName?: string
  }): void {
    this.mailer.send(
      'invitation',
      invitationMail({
        to: params.email,
        link: this.linkFor(params.token),
        establishmentName: params.establishmentName,
        soignantName: params.soignantName,
      }),
    )
  }

  // Ne lève jamais et ne dit rien : la route répond pareil que l'adresse existe ou non.
  // Un compte désactivé ne reçoit rien (`consume` le refuserait de toute façon).
  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.userRepository.findByEmail(email).catch(() => null)
    if (!user || user.deactivatedAt !== null) {
      return
    }
    const { token } = await this.issue(
      user.id,
      user.id,
      undefined,
      RESET_VALIDITY_MS,
    )
    this.mailer.send(
      'password-reset',
      passwordResetMail({ to: user.email, link: this.linkFor(token) }),
    )
  }

  async assertResendAllowed(userId: string): Promise<void> {
    const last = await this.accessLinkRepository.findLatestCreatedAt(userId)
    if (last && Date.now() - last.getTime() < RESEND_COOLDOWN_MS) {
      throw Boom.tooManyRequests(
        'An invitation was sent less than 5 minutes ago',
      )
    }
  }

  // Pour chaque compte : son lien est-il encore utilisable, et à partir de quand le renvoyer.
  async invitationLinks(
    userIds: string[],
  ): Promise<Map<string, InvitationLinkState>> {
    if (userIds.length === 0) {
      return new Map()
    }
    const now = Date.now()
    const links = await this.accessLinkRepository.findLatestLinks(userIds)
    return new Map(
      links.map((link) => {
        const resendableAt = link.createdAt.getTime() + RESEND_COOLDOWN_MS
        return [
          link.userId,
          {
            active: link.usedAt === null && link.expiresAt.getTime() > now,
            resendableAt: resendableAt > now ? new Date(resendableAt) : null,
          },
        ]
      }),
    )
  }

  async issue(
    userId: string,
    issuedBy: string,
    client?: PrimaTransactionClient,
    validityMs: number = INVITATION_VALIDITY_MS,
  ): Promise<{ token: string }> {
    const now = new Date()
    const token = randomToken(TOKEN_BYTES)
    // Réémettre invalide les liens encore utilisables avant de créer le nouveau. Limite assumée : deux
    // émissions concurrentes pour le même compte peuvent laisser plus d'un lien valide (borné par
    // l'expiration, access-link.test.ts le constate).
    await this.accessLinkRepository.invalidateActiveForUser(userId, now, client)
    await this.accessLinkRepository.create(
      {
        userId,
        tokenHash: sha256Hex(token),
        createdBy: issuedBy,
        expiresAt: new Date(now.getTime() + validityMs),
      },
      client,
    )
    // Le jeton en clair n'est rendu QU'ICI : la base ne voit jamais que son empreinte
    // (`AccessLink.tokenHash`), jamais le jeton — voir prisma/schema.prisma.
    return { token }
  }

  async consume(token: string, password: string): Promise<{ email: string }> {
    const tokenHash = sha256Hex(token)
    const link =
      await this.accessLinkRepository.findByTokenHashWithUser(tokenHash)
    if (!link) {
      throw Boom.resourceGone(INVALID_OR_EXPIRED)
    }
    // Avant toute consommation : le refus ne brûle pas le jeton.
    if (link.user.deactivatedAt !== null) {
      throw Boom.unauthorized('Account deactivated')
    }
    const now = new Date()
    // Usage unique tenu par la base, y compris sous course.
    const consumed = await this.accessLinkRepository.consumeIfActive(
      tokenHash,
      now,
    )
    if (!consumed) {
      throw Boom.resourceGone(INVALID_OR_EXPIRED)
    }
    await this.userRepository.updatePassword(link.userId, password)
    // L'adresse du compte que le lien désigne : la page s'y connecte, sans la redemander.
    return { email: link.user.email }
  }
}

export { AccessLinkDomain }
