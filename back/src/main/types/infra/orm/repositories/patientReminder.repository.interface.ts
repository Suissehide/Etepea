export type PushSubscriptionInput = {
  endpoint: string
  p256dh: string
  auth: string
}

export type ReminderAccountRow = {
  id: string
  patientId: string
  email: string
  reminderPush: boolean
  reminderEmail: boolean
  pushSubscriptions: PushSubscriptionInput[]
}

export interface PatientReminderRepositoryInterface {
  savePushSubscription(
    accountId: string,
    subscription: PushSubscriptionInput,
  ): Promise<void>
  deletePushSubscription(accountId: string, endpoint: string): Promise<void>
  // Planificateur, sous runAsSystem : comptes ouverts, conditions acceptées.
  reminderAccounts(): Promise<ReminderAccountRow[]>
  // Heure de la première séance par patient sur [from, to[, sans absence annoncée ni thématique interne.
  firstSessions(
    patientIds: string[],
    from: Date,
    to: Date,
  ): Promise<Map<string, Date>>
  alreadyReminded(accountIds: string[], day: string): Promise<Set<string>>
  forgetEndpoints(endpoints: string[]): Promise<void>
}
