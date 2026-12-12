import { buildTestApp, type TestApp } from './setup/app'
import { testDb, truncateAll } from './setup/db'
import { createEstablishment, createUser, signIn } from './setup/fixtures'

describe('DELETE /super-admin/users/:userId', () => {
  let testApp: TestApp
  let superAdminCookies: { access_token: string }
  let superAdminId: string

  beforeAll(async () => {
    await truncateAll()
    testApp = await buildTestApp()
    superAdminId = (
      await createUser({ email: 'super@medisync.fr', isSuperAdmin: true })
    ).id
    superAdminCookies = await signIn(testApp.app, 'super@medisync.fr')
  })

  afterAll(async () => {
    await testApp.close()
    await testDb.$disconnect()
  })

  const remove = (userId: string) =>
    testApp.app.inject({
      method: 'DELETE',
      url: `/super-admin/users/${userId}`,
      cookies: superAdminCookies,
    })

  it('supprime le compte et ses rattachements, et le journalise avec son adresse', async () => {
    const est = await createEstablishment('Clinique')
    const user = await createUser({
      email: 'parti@clinique.fr',
      memberships: [{ establishmentId: est.id, role: 'ADMIN' }],
    })

    expect((await remove(user.id)).statusCode).toBe(204)

    expect(await testDb.user.findUnique({ where: { id: user.id } })).toBeNull()
    expect(
      await testDb.establishmentMembership.count({
        where: { userId: user.id },
      }),
    ).toBe(0)
    let log = null
    for (let i = 0; i < 20 && !log; i++) {
      log = await testDb.activityLog.findFirst({
        where: { action: 'user.deleted', entityID: user.id },
      })
      if (!log) {
        await new Promise((r) => setTimeout(r, 50))
      }
    }
    expect(log).toMatchObject({
      userID: superAdminId,
      detail: 'parti@clinique.fr',
    })
  })

  it('refuse de supprimer un super-admin (409) et un compte inconnu (404)', async () => {
    const autre = await createUser({
      email: 'autre-super@medisync.fr',
      isSuperAdmin: true,
    })
    expect((await remove(autre.id)).statusCode).toBe(409)
    expect((await remove(superAdminId)).statusCode).toBe(409)
    expect((await remove('cjld2cjxh0000qzrmn831i7rn')).statusCode).toBe(404)
  })

  it('reste invisible a un compte sans le drapeau (404)', async () => {
    const cible = await createUser({ email: 'cible@clinique.fr' })
    await createUser({ email: 'simple@clinique.fr' })
    const simple = await signIn(testApp.app, 'simple@clinique.fr')
    const res = await testApp.app.inject({
      method: 'DELETE',
      url: `/super-admin/users/${cible.id}`,
      cookies: simple,
    })
    expect(res.statusCode).toBe(404)
  })
})
