import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import webpush from 'web-push'

import { patientReminderMail } from '../infra/mail/templates'
import type { Config } from '../types/application/config'
import type { IocContainer } from '../types/application/ioc'
import type {
  PatientReminderDomainInterface,
  PatientReminders,
} from '../types/domain/patientReminder.domain.interface'
import type { MailerInterface } from '../types/infra/mail/mailer.interface'
import type {
  PatientReminderRepositoryInterface,
  PushSubscriptionInput,
  ReminderAccountRow,
} from '../types/infra/orm/repositories/patientReminder.repository.interface'
import type {
  PatientAccountEntity,
  PatientSpaceRepositoryInterface,
} from '../types/infra/orm/repositories/patientSpace.repository.interface'
import type { Logger } from '../types/utils/logger'

dayjs.extend(timezone)
dayjs.extend(utc)

const PARIS = 'Europe/Paris'
const REMINDER_HOUR = 18
const VAPID_SUBJECT = 'mailto:contact@etepea.fr'
// Au-delà d'une journée, un rappel de la veille n'a plus de sens.
const PUSH_TTL_SECONDS = 24 * 60 * 60

// Séances en heure murale de Paris écrite en UTC (utils/date.ts) : on lit l'heure telle quelle.
export const reminderText = (start: Date): string => {
  const h = start.getUTCHours()
  const m = start.getUTCMinutes()
  const heure = m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`
  return `Rappel : vous avez rendez-vous demain à ${heure}.`
}

// Demain à Paris, en bornes du stockage (minuit UTC du jour mural).
export const tomorrowOf = (
  now: Date,
): { day: string; from: Date; to: Date } => {
  const day = dayjs(now).tz(PARIS).add(1, 'day').format('YYYY-MM-DD')
  const from = new Date(`${day}T00:00:00Z`)
  return { day, from, to: dayjs.utc(from).add(1, 'day').toDate() }
}

const isGone = (err: unknown) =>
  typeof err === 'object' &&
  err !== null &&
  'statusCode' in err &&
  (err.statusCode === 404 || err.statusCode === 410)

class PatientReminderDomain implements PatientReminderDomainInterface {
  private readonly repo: PatientReminderRepositoryInterface
  private readonly spaceRepo: PatientSpaceRepositoryInterface
  private readonly mailer: MailerInterface
  private readonly config: Config
  private readonly logger: Logger

  constructor({
    patientReminderRepository,
    patientSpaceRepository,
    mailer,
    config,
    logger,
  }: IocContainer) {
    this.repo = patientReminderRepository
    this.spaceRepo = patientSpaceRepository
    this.mailer = mailer
    this.config = config
    this.logger = logger
  }

  private get vapid() {
    const { vapidPublicKey, vapidPrivateKey } = this.config
    return vapidPublicKey && vapidPrivateKey
      ? {
          subject: VAPID_SUBJECT,
          publicKey: vapidPublicKey,
          privateKey: vapidPrivateKey,
        }
      : null
  }

  reminders(account: PatientAccountEntity): PatientReminders {
    return {
      push: account.reminderPush,
      email: account.reminderEmail,
      pushKey: this.vapid?.publicKey ?? null,
    }
  }

  async updateReminders(
    account: PatientAccountEntity,
    input: { push: boolean; email: boolean },
  ): Promise<PatientReminders> {
    const updated = await this.spaceRepo.updateAccount(account.id, {
      reminderPush: input.push,
      reminderEmail: input.email,
    })
    const choix = [input.push && 'notification', input.email && 'e-mail']
    await this.spaceRepo.log(
      account.id,
      'rappels.modifies',
      choix.filter(Boolean).join(' + ') || 'aucun',
    )
    return this.reminders(updated)
  }

  subscribe(
    account: PatientAccountEntity,
    subscription: PushSubscriptionInput,
  ): Promise<void> {
    return this.repo.savePushSubscription(account.id, subscription)
  }

  unsubscribe(account: PatientAccountEntity, endpoint: string): Promise<void> {
    return this.repo.deletePushSubscription(account.id, endpoint)
  }

  async runOnce(now: Date): Promise<{ push: number; email: number }> {
    const sent = { push: 0, email: 0 }
    if (dayjs(now).tz(PARIS).hour() < REMINDER_HOUR) {
      return sent
    }
    const { day, from, to } = tomorrowOf(now)
    const accounts = await this.repo.reminderAccounts()
    if (accounts.length === 0) {
      return sent
    }
    const first = await this.repo.firstSessions(
      [...new Set(accounts.map((a) => a.patientId))],
      from,
      to,
    )
    const due = accounts.filter((a) => first.has(a.patientId))
    if (due.length === 0) {
      return sent
    }
    const done = await this.repo.alreadyReminded(
      due.map((a) => a.id),
      day,
    )
    for (const account of due.filter((a) => !done.has(a.id))) {
      const text = reminderText(first.get(account.patientId) as Date)
      const channel = await this.#remind(account, text)
      if (channel) {
        sent[channel] += 1
        await this.spaceRepo.log(
          account.id,
          `rappel.${channel === 'push' ? 'notification' : 'email'}`,
          day,
        )
      }
    }
    return sent
  }

  // Notification si un appareil la reçoit ; sinon e-mail, si le patient l'a gardé.
  async #remind(
    account: ReminderAccountRow,
    text: string,
  ): Promise<'push' | 'email' | null> {
    if (
      account.reminderPush &&
      (await this.#push(account.pushSubscriptions, text))
    ) {
      return 'push'
    }
    if (account.reminderEmail) {
      this.mailer.send(
        'patient-reminder',
        patientReminderMail({
          to: account.email,
          text,
          link: `${this.config.patientUrl}/agenda`,
        }),
      )
      return 'email'
    }
    return null
  }

  async #push(
    subscriptions: PushSubscriptionInput[],
    text: string,
  ): Promise<boolean> {
    const vapidDetails = this.vapid
    if (!vapidDetails || subscriptions.length === 0) {
      return false
    }
    const payload = JSON.stringify({
      title: 'Etepea',
      body: text,
      url: '/agenda',
    })
    const gone: string[] = []
    let delivered = false
    for (const s of subscriptions) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { vapidDetails, TTL: PUSH_TTL_SECONDS },
        )
        delivered = true
      } catch (err) {
        if (isGone(err)) {
          gone.push(s.endpoint)
        } else {
          const errorClass =
            err instanceof Error ? err.constructor.name : typeof err
          this.logger.error(
            `Rappel patient : envoi push échoué [${errorClass}]`,
          )
        }
      }
    }
    await this.repo.forgetEndpoints(gone)
    return delivered
  }
}

export { PatientReminderDomain }
