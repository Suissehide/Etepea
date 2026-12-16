import { jest } from '@jest/globals'

import {
  PatientReminderDomain,
  reminderText,
  tomorrowOf,
} from '../../../main/domain/patientReminder.domain'
import type { IocContainer } from '../../../main/types/application/ioc'
import type { ReminderAccountRow } from '../../../main/types/infra/orm/repositories/patientReminder.repository.interface'

const account = (
  over: Partial<ReminderAccountRow> = {},
): ReminderAccountRow => ({
  id: 'acc',
  patientId: 'pat',
  email: 'p@exemple.fr',
  reminderPush: true,
  reminderEmail: true,
  pushSubscriptions: [],
  ...over,
})

const build = (accounts: ReminderAccountRow[], reminded: string[] = []) => {
  const send = jest.fn()
  const log = jest.fn(() => Promise.resolve())
  const domain = new PatientReminderDomain({
    patientReminderRepository: {
      reminderAccounts: () => Promise.resolve(accounts),
      firstSessions: () =>
        Promise.resolve(new Map([['pat', new Date('2026-12-17T10:30:00Z')]])),
      alreadyReminded: () => Promise.resolve(new Set(reminded)),
      forgetEndpoints: () => Promise.resolve(),
    },
    patientSpaceRepository: { log },
    mailer: { send },
    config: { patientUrl: 'https://patient.test' },
    logger: { error: jest.fn() },
  } as unknown as IocContainer)
  return { domain, send, log }
}

// 18 h 30 à Paris le 16 décembre (UTC+1).
const SOIR = new Date('2026-12-16T17:30:00Z')

describe('PatientReminderDomain', () => {
  it('texte neutre, heure murale lue telle quelle', () => {
    expect(reminderText(new Date('2026-12-17T10:00:00Z'))).toBe(
      'Rappel : vous avez rendez-vous demain à 10 h.',
    )
    expect(reminderText(new Date('2026-12-17T09:05:00Z'))).toBe(
      'Rappel : vous avez rendez-vous demain à 9 h 05.',
    )
  })

  it('demain se compte à Paris : 23 h 30 Paris le 16 est déjà le 17 en UTC+0', () => {
    expect(tomorrowOf(new Date('2026-12-16T22:30:00Z')).day).toBe('2026-12-17')
    expect(tomorrowOf(new Date('2026-12-16T23:30:00Z')).day).toBe('2026-12-18')
  })

  it('rien avant 18 h', async () => {
    const { domain, send } = build([account()])
    expect(await domain.runOnce(new Date('2026-12-16T16:59:00Z'))).toEqual({
      push: 0,
      email: 0,
    })
    expect(send).not.toHaveBeenCalled()
  })

  it('sans appareil abonné, e-mail et trace au journal', async () => {
    const { domain, send, log } = build([account()])
    expect(await domain.runOnce(SOIR)).toEqual({ push: 0, email: 1 })
    expect(send).toHaveBeenCalledTimes(1)
    expect(log).toHaveBeenCalledWith('acc', 'rappel.email', '2026-12-17')
  })

  it('e-mail refusé et pas d appareil : rien', async () => {
    const { domain, send } = build([account({ reminderEmail: false })])
    expect(await domain.runOnce(SOIR)).toEqual({ push: 0, email: 0 })
    expect(send).not.toHaveBeenCalled()
  })

  it('déjà rappelé ce jour : pas de second envoi', async () => {
    const { domain, send } = build([account()], ['acc'])
    await domain.runOnce(SOIR)
    expect(send).not.toHaveBeenCalled()
  })
})
