import type { FastifyInstance } from 'fastify'

import type { EstablishmentRole, ServiceRole } from '../../../generated/enums'
import { defaultRolesData } from '../../../main/utils/default-roles'
import { hashPassword } from '../../../main/utils/hash'
import type { RolePreset } from '../../../main/utils/permissions'
import { DEFAULT_CATEGORIES } from '../../../main/utils/service-field-types'
import { testDb } from './db'

export const DEFAULT_PASSWORD = 'Password123!!'

export const createEstablishment = (name = 'Etab') =>
  testDb.establishment.create({ data: { name } })

// Un service naît avec ses quatre rôles par défaut.
export const createService = async (
  establishmentId: string,
  name = `Service ${Math.random()}`,
) => {
  const service = await testDb.service.create({
    data: { establishmentId, name },
  })
  await testDb.serviceRoleDef.createMany({
    data: defaultRolesData(service.id, establishmentId),
  })
  return service
}

export const roleIdOf = async (serviceId: string, preset: RolePreset) =>
  (
    await testDb.serviceRoleDef.findFirstOrThrow({
      where: { serviceId, preset },
    })
  ).id

// Les deux catégories à date d'un service, posées en base comme le fait la migration.
export const createDateCategories = async (
  establishmentId: string,
  serviceId: string,
) => {
  const created = await Promise.all(
    DEFAULT_CATEGORIES.map((c) =>
      testDb.serviceFieldCategory.create({
        data: { establishmentId, serviceId, ...c },
      }),
    ),
  )
  const entry = created.find((c) => c.dateField === 'entryDate')
  const exit = created.find((c) => c.dateField === 'exitDate')
  if (!entry || !exit) {
    throw new Error('DEFAULT_CATEGORIES doit porter les deux catégories à date')
  }
  return { entryId: entry.id, exitId: exit.id }
}

type MembershipFixture = {
  establishmentId: string
  role?: EstablishmentRole
  // Le soignant incarne dans un service se pose sur l'affectation de service (2026-09-29).
  services?: {
    serviceId: string
    role: ServiceRole
    // Rôle en base ; à défaut, celui du préréglage `role`.
    roleId?: string
    soignantId?: string | null
  }[]
}

// Crée un compte et, pour chaque etablissement donné, son appartenance ainsi
// que ses appartenances de service. Un mot de passe par défaut est utilisé
// si aucun n'est fourni : suffisant pour les tests qui n'ont pas besoin d'un
// mot de passe distinct par utilisateur.
export const createUser = async (params: {
  email: string
  password?: string
  isSuperAdmin?: boolean
  firstName?: string
  lastName?: string
  memberships?: MembershipFixture[]
}) => {
  const { hash, salt } = hashPassword(params.password ?? DEFAULT_PASSWORD)
  const user = await testDb.user.create({
    data: {
      email: params.email,
      password: hash,
      salt,
      isSuperAdmin: params.isSuperAdmin ?? false,
      firstName: params.firstName ?? null,
      lastName: params.lastName ?? null,
    },
  })
  for (const m of params.memberships ?? []) {
    await testDb.establishmentMembership.create({
      data: {
        userId: user.id,
        establishmentId: m.establishmentId,
        role: m.role ?? 'MEMBER',
        serviceMemberships: {
          create: await Promise.all(
            (m.services ?? []).map(async (s) => ({
              serviceId: s.serviceId,
              roleId: s.roleId ?? (await roleIdOf(s.serviceId, s.role)),
              soignantIds: s.soignantId ? [s.soignantId] : [],
              establishmentId: m.establishmentId,
            })),
          ),
        },
      },
    })
  }
  return user
}

// Authentifie un utilisateur déjà créé et renvoie le cookie de session, prêt
// à passer à `app.inject({ cookies })`.
export const signIn = async (
  app: FastifyInstance,
  email: string,
  password = DEFAULT_PASSWORD,
) => {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/sign-in',
    payload: { email, password },
  })
  if (res.statusCode >= 300) {
    throw new Error(`sign-in failed: ${res.statusCode} ${res.body}`)
  }
  const token = res.cookies.find((c) => c.name === 'access_token')?.value
  if (!token) {
    throw new Error('no access_token cookie')
  }
  return { access_token: token }
}

// Un octroi temporaire, tel que le posera plus tard la route d'émission — ici créé
// directement en base, ce test n'exerçant que la lecture (résolution de tenant / `/me`).
export const grantAccess = (params: {
  userId: string
  establishmentId: string
  expiresAt: Date
  reason?: string
  revokedAt?: Date | null
}) =>
  testDb.superAdminAccessGrant.create({
    data: {
      userId: params.userId,
      establishmentId: params.establishmentId,
      expiresAt: params.expiresAt,
      reason: params.reason ?? 'diagnostic',
      revokedAt: params.revokedAt ?? null,
    },
  })

export const tenantUrl = (
  establishmentId: string,
  serviceId: string,
  path: string,
) => `/e/${establishmentId}/s/${serviceId}${path}`

export const adminUrl = (establishmentId: string, path: string) =>
  `/e/${establishmentId}/admin${path}`

// Deux services dans le même établissement, un utilisateur membre de chacun
// (coordinateur, pour disposer de toutes les permissions de service). Sert
// de socle aux tests d'isolation et de résolution du tenant.
export const twoServicesScenario = async (app: FastifyInstance) => {
  const est = await createEstablishment()
  const serviceA = await createService(est.id, 'A')
  const serviceB = await createService(est.id, 'B')
  await createUser({
    email: 'a@test.fr',
    memberships: [
      {
        establishmentId: est.id,
        services: [{ serviceId: serviceA.id, role: 'COORDINATEUR' }],
      },
    ],
  })
  await createUser({
    email: 'b@test.fr',
    memberships: [
      {
        establishmentId: est.id,
        services: [{ serviceId: serviceB.id, role: 'COORDINATEUR' }],
      },
    ],
  })
  const cookiesA = await signIn(app, 'a@test.fr')
  const cookiesB = await signIn(app, 'b@test.fr')
  return { est, serviceA, serviceB, cookiesA, cookiesB }
}
