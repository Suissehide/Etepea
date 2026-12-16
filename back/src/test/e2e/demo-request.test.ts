import type { Mail } from '../../main/types/infra/mail/mailer.interface'
import { buildTestApp, type TestApp } from './setup/app'

const demande = {
  firstName: 'Anne',
  lastName: 'Martin',
  email: 'anne@clinique.fr',
  establishment: 'Clinique des Lilas',
  role: 'IDE',
}

describe('demande de demo du site vitrine', () => {
  let testApp: TestApp
  let sent: Mail[]

  beforeAll(async () => {
    testApp = await buildTestApp()
    jest
      .spyOn(testApp.instances.mailer, 'send')
      .mockImplementation((_kind, mail) => {
        sent.push(mail)
      })
  })

  afterAll(() => testApp.close())

  beforeEach(() => {
    sent = []
  })

  const post = (payload: object) =>
    testApp.app.inject({ method: 'POST', url: '/demo-request', payload })

  it('sans SMTP, repond 503 au lieu de pretendre l avoir envoyee', async () => {
    jest
      .spyOn(testApp.instances.mailer, 'enabled', 'get')
      .mockReturnValue(false)
    const res = await post(demande)
    expect(res.statusCode).toBe(503)
    expect(sent).toHaveLength(0)
  })

  it('avec SMTP, envoie le mail et repond 204', async () => {
    jest.spyOn(testApp.instances.mailer, 'enabled', 'get').mockReturnValue(true)
    const res = await post(demande)
    expect(res.statusCode).toBe(204)
    expect(sent).toHaveLength(1)
    expect(sent[0].subject).toContain('Clinique des Lilas')
  })

  it('champ piege rempli : 204 sans envoi, meme sans SMTP', async () => {
    jest
      .spyOn(testApp.instances.mailer, 'enabled', 'get')
      .mockReturnValue(false)
    const res = await post({ ...demande, website: 'bot' })
    expect(res.statusCode).toBe(204)
    expect(sent).toHaveLength(0)
  })
})
