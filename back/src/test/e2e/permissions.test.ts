import type {
  ServicePermission,
  ServiceRole,
} from '../../main/utils/permissions'
import { DEFAULT_ROLE_PERMISSIONS } from '../../main/utils/permissions'
import { buildTestApp, type TestApp } from './setup/app'
import { testDb, truncateAll } from './setup/db'
import {
  createEstablishment,
  createService,
  createUser,
  signIn,
  tenantUrl,
} from './setup/fixtures'

// Un identifiant syntaxiquement valide (25 caractères, format cuid) mais qui
// n'existe dans aucune table : suffisant pour passer la validation de forme
// et atteindre le contrôle de permission, sans dépendre d'une ressource
// réellement créée. Un rôle qui détient la permission peut alors recevoir un
// 404/400/201 selon la route — tout sauf 403, la seule chose que ce fichier
// vérifie.
const FAKE_ID = 'clzzzzzzzzzzzzzzzzzzzzzzz'

// Une route représentative par permission de service. Le choix des routes
// suit `back/src/main/interfaces/http/fastify/routes/*.ts` : `permission:` y
// est déclaré par le garde-fou `assertRoutePermission`, donc chaque route
// listée ici porte bien la permission qu'elle prétend représenter.
//
// `pdf:export` et `members:read` sont absentes : la matrice les déclare mais
// aucune route ne les consomme aujourd'hui (voir le rapport de tâche) — il
// n'existe donc rien à sonder pour elles.
//
// `heldStatus` : quatre permissions (`planning:read`, `referentials:read`,
// `patient:read`, `notifications:own`) figurent dans `READ_ALL` et sont donc détenues
// par les quatre rôles — la branche « détenue » de la boucle ci-dessous s'y
// exécute toujours, jamais la branche « refusée ». Un simple `not.toBe(403)`
// y passerait sur un 200, un 404, un 500 ou une route mal orthographiée :
// rien n'y serait falsifiable. Pour ces quatre-là, on affirme donc le code
// exact (200, une simple liste). Les autres probes n'ont pas ce défaut :
// au moins un rôle les refuse, ce qui exerce déjà la branche 403 pour de
// vrai ; leur branche « détenue » reste `not.toBe(403)` faute d'un code
// unique fiable (l'identifiant factice produit 201, 400 ou 404 selon la
// route et le domaine).
const probes: {
  permission: ServicePermission
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  path: string
  payload?: unknown
  heldStatus?: number
}[] = [
  {
    permission: 'planning:read',
    method: 'GET',
    path: '/slot',
    heldStatus: 200,
  },
  {
    permission: 'forbidden-weeks:write',
    method: 'POST',
    path: '/forbidden-week',
    payload: { date: '2026-01-05' },
  },
  {
    permission: 'planning-slots:delete',
    method: 'DELETE',
    path: '/slot/cjld2cjxh0000qzrmn831i7rn',
  },
  {
    permission: 'planning-pathways:write',
    method: 'DELETE',
    path: '/pathway/cjld2cjxh0000qzrmn831i7rn',
  },
  {
    permission: 'planning:restore',
    method: 'POST',
    path: '/planning/restore/cjld2cjxh0000qzrmn831i7rn',
  },
  {
    permission: 'referentials:read',
    method: 'GET',
    path: '/thematic',
    heldStatus: 200,
  },
  {
    permission: 'thematics:write',
    method: 'POST',
    path: '/thematic',
    payload: { name: 'X', soignantIDs: [] },
  },
  {
    permission: 'thematics:write',
    method: 'PATCH',
    path: `/thematic/${FAKE_ID}`,
    payload: { role: null },
  },
  {
    permission: 'referentials:read',
    method: 'GET',
    path: '/service-field-categories',
    heldStatus: 200,
  },
  {
    permission: 'patient-form:write',
    method: 'POST',
    path: '/service-field-categories',
    payload: { label: 'X' },
  },
  {
    permission: 'pathway-templates:write',
    method: 'POST',
    path: '/pathway-template',
    payload: {
      name: 'X',
      color: '#000000',
      mainTag: 'X',
      slotTemplateIDs: [],
    },
  },
  {
    permission: 'patient:read',
    method: 'GET',
    path: '/patient',
    heldStatus: 200,
  },
  {
    permission: 'patient:create',
    method: 'POST',
    path: '/patient',
    payload: { firstName: 'A', lastName: 'B' },
  },
  {
    permission: 'patient:delete',
    method: 'DELETE',
    path: `/patient/${FAKE_ID}`,
  },
  {
    permission: 'clinical:read',
    method: 'GET',
    path: `/patient/${FAKE_ID}/diagnostic`,
  },
  {
    permission: 'clinical:write',
    method: 'POST',
    path: `/patient/${FAKE_ID}/diagnostic`,
    payload: { templateId: FAKE_ID },
  },
  {
    permission: 'appointment:write',
    method: 'DELETE',
    path: `/patient/${FAKE_ID}/enrollment-issue/${FAKE_ID}`,
  },
  { permission: 'tasks:read', method: 'GET', path: '/taches', heldStatus: 200 },
  {
    permission: 'tasks:write',
    method: 'PATCH',
    path: `/taches/${FAKE_ID}`,
    payload: { done: true },
  },
  {
    permission: 'notifications:own',
    method: 'GET',
    path: '/notifications',
    heldStatus: 200,
  },
  // Jeu inexistant : le détenteur reçoit 404, jamais 403. L'export a sa propre sonde : une erreur
  // de littéral de permission sur cette route-là boote sans broncher.
  {
    permission: 'stats:read',
    method: 'GET',
    path: `/indicator-sets/${FAKE_ID}/results?from=2026-01-01&to=2026-12-31`,
  },
  {
    permission: 'stats:read',
    method: 'GET',
    path: `/indicator-sets/${FAKE_ID}/export?from=2026-01-01&to=2026-12-31`,
  },
  {
    permission: 'stats:write',
    method: 'PUT',
    path: `/indicator-sets/${FAKE_ID}/answers/2026/${FAKE_ID}`,
    payload: { boolValue: true },
  },
  {
    permission: 'stats:write',
    method: 'POST',
    path: `/indicator-sets/${FAKE_ID}/preview`,
    payload: {
      indicator: { nature: 'unavailable', note: 'x' },
      from: '2026-01-01',
      to: '2026-12-31',
    },
  },
  {
    permission: 'stats:read',
    method: 'GET',
    path: '/activity-settings',
    heldStatus: 200,
  },
  {
    permission: 'activity:read',
    method: 'GET',
    path: '/activite?from=2026-01-01&to=2026-12-31',
    heldStatus: 200,
  },
  {
    permission: 'stats:read',
    method: 'GET',
    path: '/indicator-sets',
    heldStatus: 200,
  },
  {
    permission: 'stats:read',
    method: 'GET',
    path: '/indicator-catalog',
    heldStatus: 200,
  },
  {
    permission: 'stats:write',
    method: 'POST',
    path: '/indicator-sets',
    payload: { name: 'X' },
  },
  {
    permission: 'stats:write',
    method: 'PATCH',
    path: '/activity-settings',
    payload: { stopReasonFieldKey: null, completedChoiceKey: null },
    heldStatus: 200,
  },
  {
    permission: 'referentials:read',
    method: 'GET',
    path: '/service-info',
    heldStatus: 200,
  },
  {
    permission: 'service-members:manage',
    method: 'PATCH',
    path: '/service-info',
    payload: { infoEnabled: false, infoTitle: null, infoText: null },
    heldStatus: 200,
  },
]

const roles: ServiceRole[] = [
  'COORDINATEUR',
  'INTERVENANT',
  'SECRETARIAT',
  'LECTURE',
]

describe('permissions par role de service', () => {
  let t: TestApp
  let establishmentId: string
  let serviceId: string
  // Une connexion par rôle, partagée par toutes les sondes de ce rôle :
  // `POST /auth/sign-in` est limité en débit (10/minute), et une connexion
  // par sonde (11 x 4 rôles) le dépasserait largement.
  const cookiesByRole = new Map<ServiceRole, { access_token: string }>()

  beforeAll(async () => {
    t = await buildTestApp()
    await truncateAll()
    const est = await createEstablishment()
    const service = await createService(est.id)
    establishmentId = est.id
    serviceId = service.id

    for (const role of roles) {
      const email = `${role.toLowerCase()}@test.fr`
      await createUser({
        email,
        memberships: [{ establishmentId, services: [{ serviceId, role }] }],
      })
      cookiesByRole.set(role, await signIn(t.app, email))
    }
  })

  afterAll(async () => {
    await t.close()
    await testDb.$disconnect()
  })

  describe.each(roles)('role %s', (role) => {
    // Dérivé de la matrice plutôt que recopié : si `DEFAULT_ROLE_PERMISSIONS`
    // change, l'attente suit automatiquement.
    it.each(probes)(
      '$permission -> 403 ssi non detenu',
      async ({ permission, method, path, payload, heldStatus }) => {
        const cookies = cookiesByRole.get(role)
        if (!cookies) {
          throw new Error(`no cookies for role ${role}`)
        }
        const res = await t.app.inject({
          method,
          url: tenantUrl(establishmentId, serviceId, path),
          cookies,
          payload: payload as never,
        })
        if (DEFAULT_ROLE_PERMISSIONS[role].includes(permission)) {
          if (heldStatus === undefined) {
            expect(res.statusCode).not.toBe(403)
          } else {
            expect(res.statusCode).toBe(heldStatus)
          }
        } else {
          expect(res.statusCode).toBe(403)
        }
      },
    )
  })
})

describe("permissions d'un rôle personnalisé", () => {
  let t: TestApp
  let establishmentId: string
  let serviceId: string
  let patientId: string
  const cookies: Record<string, { access_token: string }> = {}

  const asRole = async (name: string, permissions: ServicePermission[]) => {
    const role = await testDb.serviceRoleDef.create({
      data: { establishmentId, serviceId, name, permissions },
    })
    const email = `${name}@test.fr`
    await createUser({
      email,
      memberships: [
        {
          establishmentId,
          services: [{ serviceId, role: 'LECTURE', roleId: role.id }],
        },
      ],
    })
    cookies[name] = await signIn(t.app, email)
  }
  const call = (
    name: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    path: string,
    payload?: unknown,
  ) =>
    t.app.inject({
      method,
      url: tenantUrl(establishmentId, serviceId, path),
      cookies: cookies[name],
      payload: payload as never,
    })

  beforeAll(async () => {
    t = await buildTestApp()
    await truncateAll()
    const est = await createEstablishment()
    const service = await createService(est.id)
    establishmentId = est.id
    serviceId = service.id
    patientId = (
      await testDb.patient.create({
        data: {
          establishmentId,
          firstName: 'A',
          lastName: 'B',
          createDate: new Date(),
        },
      })
    ).id
    await testDb.patientServiceFile.create({
      data: { establishmentId, serviceId, patientId },
    })
    await asRole('planning', ['planning:read', 'forbidden-weeks:write'])
    await asRole('creation', ['planning:read', 'planning-slots:create'])
    await asRole('modif', ['patient:read', 'patient:write'])
    await asRole('rdv', ['patient:read', 'appointment:write'])
  })

  afterAll(async () => {
    await t.close()
    await testDb.$disconnect()
  })

  it('forbidden-weeks:write ne suffit pas pour un parcours théorique', async () => {
    expect(
      (
        await call('planning', 'POST', '/forbidden-week', {
          date: '2026-01-05',
        })
      ).statusCode,
    ).not.toBe(403)
    expect(
      (
        await call('planning', 'POST', '/pathway-template', {
          name: 'X',
          color: '#000000',
          mainTag: 'X',
          slotTemplateIDs: [],
        })
      ).statusCode,
    ).toBe(403)
  })

  it('créer des créneaux ne permet ni de les supprimer, ni de bloquer, ni de restaurer', async () => {
    const id = 'cjld2cjxh0000qzrmn831i7rn'
    expect((await call('creation', 'DELETE', `/slot/${id}`)).statusCode).toBe(
      403,
    )
    expect(
      (await call('creation', 'PATCH', `/slot/${id}`, {})).statusCode,
    ).toBe(403)
    expect(
      (
        await call('creation', 'POST', '/forbidden-week', {
          date: '2026-01-05',
        })
      ).statusCode,
    ).toBe(403)
    expect(
      (await call('creation', 'DELETE', `/pathway/${id}`)).statusCode,
    ).toBe(403)
    expect(
      (await call('creation', 'POST', `/planning/restore/${id}`)).statusCode,
    ).toBe(403)
  })

  it('patient:write sans patient:create modifie mais ne crée pas', async () => {
    expect(
      (
        await call('modif', 'POST', '/patient', {
          firstName: 'A',
          lastName: 'B',
        })
      ).statusCode,
    ).toBe(403)
    expect(
      (
        await call('modif', 'PATCH', `/patient/${patientId}`, {
          firstName: 'C',
        })
      ).statusCode,
    ).toBe(200)
  })

  it('appointment:write sans appointment:create ne crée pas de rendez-vous', async () => {
    expect(
      (
        await call('rdv', 'POST', '/appointment', {
          slotID: FAKE_ID,
          patientIDs: [],
          startDate: '2026-01-05T09:00:00.000Z',
          endDate: '2026-01-05T10:00:00.000Z',
        })
      ).statusCode,
    ).toBe(403)
  })
})
