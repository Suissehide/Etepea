import { buildTestApp, type TestApp } from './setup/app'
import { testDb, truncateAll } from './setup/db'
import { createUser, DEFAULT_PASSWORD } from './setup/fixtures'

// « Rester connecté » : sans la case, cookies de session (perdus à la fermeture du
// navigateur, poste partagé d'un service) ; avec, cookies de 30 jours, gardés au renouvellement.
describe('POST /auth/sign-in — Rester connecté', () => {
  let testApp: TestApp

  beforeAll(async () => {
    testApp = await buildTestApp()
  })

  afterAll(async () => {
    await testApp.close()
    await testDb.$disconnect()
  })

  beforeEach(async () => {
    await truncateAll()
  })

  const cookie = (
    res: { cookies: { name: string; maxAge?: number; value: string }[] },
    nom: string,
  ) => res.cookies.find((c) => c.name === nom)

  const connecter = (remember?: boolean) =>
    testApp.app.inject({
      method: 'POST',
      url: '/auth/sign-in',
      payload: {
        email: 'soignant@etab.fr',
        password: DEFAULT_PASSWORD,
        ...(remember === undefined ? {} : { remember }),
      },
    })

  it('sans la case, les cookies sont de session', async () => {
    await createUser({ email: 'soignant@etab.fr' })

    const res = await connecter()

    expect(res.statusCode).toBe(200)
    expect(cookie(res, 'refresh_token')?.maxAge).toBeUndefined()
    expect(cookie(res, 'access_token')?.maxAge).toBeUndefined()
  })

  it('avec la case, le renouvellement dure 30 jours et le reste après un rafraîchissement', async () => {
    await createUser({ email: 'soignant@etab.fr' })

    const res = await connecter(true)
    const renouvellement = cookie(res, 'refresh_token')
    expect(renouvellement?.maxAge).toBe(30 * 24 * 60 * 60)

    const rafraichi = await testApp.app.inject({
      method: 'POST',
      url: '/auth/refresh',
      cookies: { refresh_token: renouvellement?.value ?? '' },
    })
    expect(rafraichi.statusCode).toBe(200)
    expect(cookie(rafraichi, 'refresh_token')?.maxAge).toBe(30 * 24 * 60 * 60)
  })
})
