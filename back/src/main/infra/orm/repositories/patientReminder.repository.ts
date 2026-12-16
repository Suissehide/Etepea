import type { IocContainer } from '../../../types/application/ioc'
import type {
  PatientReminderRepositoryInterface,
  PushSubscriptionInput,
  ReminderAccountRow,
} from '../../../types/infra/orm/repositories/patientReminder.repository.interface'
import type { PostgresPrismaClient } from '../postgres-client'

export const REMINDER_ACTIONS = ['rappel.notification', 'rappel.email']

class PatientReminderRepository implements PatientReminderRepositoryInterface {
  private readonly prisma: PostgresPrismaClient

  constructor({ postgresOrm }: IocContainer) {
    this.prisma = postgresOrm.prisma
  }

  // Un appareil partagé passe au dernier compte connecté dessus.
  async savePushSubscription(
    accountId: string,
    { endpoint, p256dh, auth }: PushSubscriptionInput,
  ): Promise<void> {
    await this.prisma.patientPushSubscription.upsert({
      where: { endpoint },
      create: { accountId, endpoint, p256dh, auth },
      update: { accountId, p256dh, auth },
    })
  }

  async deletePushSubscription(
    accountId: string,
    endpoint: string,
  ): Promise<void> {
    await this.prisma.patientPushSubscription.deleteMany({
      where: { accountId, endpoint },
    })
  }

  // Comptes des patients seulement : un proche (MDS-91) n'a pas de patientId propre.
  async reminderAccounts(): Promise<ReminderAccountRow[]> {
    const rows = await this.prisma.patientAccount.findMany({
      where: {
        patientId: { not: null },
        revokedAt: null,
        termsAcceptedAt: { not: null },
        OR: [{ reminderPush: true }, { reminderEmail: true }],
      },
      select: {
        id: true,
        patientId: true,
        email: true,
        reminderPush: true,
        reminderEmail: true,
        pushSubscriptions: {
          select: { endpoint: true, p256dh: true, auth: true },
        },
      },
    })
    return rows.flatMap(({ patientId, ...row }) =>
      patientId ? [{ ...row, patientId }] : [],
    )
  }

  async firstSessions(
    patientIds: string[],
    from: Date,
    to: Date,
  ): Promise<Map<string, Date>> {
    const rows = await this.prisma.appointmentPatient.findMany({
      where: {
        patientId: { in: patientIds },
        absenceAnnouncedAt: null,
        appointment: {
          startDate: { gte: from, lt: to },
          slot: {
            archivedAt: null,
            OR: [{ thematicId: null }, { thematic: { internal: false } }],
          },
        },
      },
      select: { patientId: true, appointment: { select: { startDate: true } } },
      orderBy: { appointment: { startDate: 'asc' } },
    })
    const first = new Map<string, Date>()
    for (const row of rows) {
      if (!first.has(row.patientId)) {
        first.set(row.patientId, row.appointment.startDate)
      }
    }
    return first
  }

  async alreadyReminded(
    accountIds: string[],
    day: string,
  ): Promise<Set<string>> {
    const rows = await this.prisma.patientPortalLog.findMany({
      where: {
        accountId: { in: accountIds },
        action: { in: REMINDER_ACTIONS },
        detail: day,
      },
      select: { accountId: true },
    })
    return new Set(rows.map((r) => r.accountId))
  }

  async forgetEndpoints(endpoints: string[]): Promise<void> {
    if (endpoints.length > 0) {
      await this.prisma.patientPushSubscription.deleteMany({
        where: { endpoint: { in: endpoints } },
      })
    }
  }
}

export { PatientReminderRepository }
