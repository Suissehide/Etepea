import type { PushSubscriptionInput } from '../infra/orm/repositories/patientReminder.repository.interface'
import type { PatientAccountEntity } from '../infra/orm/repositories/patientSpace.repository.interface'

export type PatientReminders = {
  push: boolean
  email: boolean
  // Clé publique VAPID ; null : notifications indisponibles, e-mail seulement.
  pushKey: string | null
}

export interface PatientReminderDomainInterface {
  reminders(account: PatientAccountEntity): PatientReminders
  updateReminders(
    account: PatientAccountEntity,
    input: { push: boolean; email: boolean },
  ): Promise<PatientReminders>
  subscribe(
    account: PatientAccountEntity,
    subscription: PushSubscriptionInput,
  ): Promise<void>
  unsubscribe(account: PatientAccountEntity, endpoint: string): Promise<void>
  // Planificateur : rappel de la veille, à partir de 18 h (Paris).
  runOnce(now: Date): Promise<{ push: number; email: number }>
}
