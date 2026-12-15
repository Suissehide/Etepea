import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'

import { assertTenantShapedRoute } from '../plugins/tenant.plugin'
import { authRouter } from './auth'
import { DEMO_REQUEST_URL, demoRequestRouter } from './demoRequest'
import { establishmentAdminRoutes } from './establishment-admin.routes'
import { healthcheckRouter } from './healthcheck'
import {
  LEGACY_RDV_URL,
  legacyAppointmentIngestRouter,
} from './legacyAppointment'
import { meRouter } from './me'
import { PATIENT_PREFIX, patientSpaceRouter } from './patientSpace'
import {
  assertSuperAdminShapedRoute,
  SUPER_ADMIN_PREFIX,
  superAdminRoutes,
} from './super-admin.routes'
import {
  assertNoDeadAdminPatientExemption,
  assertPatientRouteUnderTenant,
  TENANT_PREFIX,
  tenantRoutes,
} from './tenant.routes'

// Routes publiques (sans session) : racine, healthcheck et authentification.
const PUBLIC_ROUTES = new Set([
  '/',
  '/health',
  DEMO_REQUEST_URL,
  LEGACY_RDV_URL,
])

const routes: FastifyPluginAsyncZod = async (fastify) => {
  // Toute route de forme multi-tenant doit déclarer sa permission, où qu'elle
  // soit enregistrée — voir assertTenantShapedRoute.
  fastify.addHook('onRoute', assertTenantShapedRoute)
  // Même garde, pour le même défaut, côté préfixe super-admin — voir assertSuperAdminShapedRoute.
  fastify.addHook('onRoute', assertSuperAdminShapedRoute)
  // Une route de lecture de dossier hors du greffon de tenant échapperait au journal : refusée au démarrage,
  // sauf exemption explicite (utils/access-log-routes.ts).
  fastify.addHook('onRoute', assertPatientRouteUnderTenant)
  // Collecte posée à la racine, où les routes d'administration sont visibles, et neuve à chaque application (les tests en montent plusieurs).
  const seenRoutes: { method: unknown; url: string }[] = []
  fastify.addHook('onRoute', (route) => {
    seenRoutes.push({ method: route.method, url: route.url })
  })
  fastify.addHook('onReady', () => {
    assertNoDeadAdminPatientExemption(seenRoutes)
    return Promise.resolve()
  })

  const { tenantContext } = fastify.iocContainer

  // Garde d'authentification globale : toute route est protégée par défaut,
  // sauf les routes publiques et le préfixe /auth/*. Ainsi une route qui
  // oublierait `verifySessionCookie` reste protégée (fail-safe).
  fastify.addHook('onRequest', async (request, reply) => {
    // `enterWith` ne referme pas sa portée : sans ce clear, une requête hériterait du tenant de la précédente.
    tenantContext.clear()
    tenantContext.enterOrigin(request.headers.origin)
    const url = request.routeOptions.url ?? request.url
    // L'espace patient a sa propre garde, sur ses propres cookies (routes/patientSpace.ts).
    if (
      PUBLIC_ROUTES.has(url) ||
      url.startsWith('/auth/') ||
      url.startsWith(`${PATIENT_PREFIX}/`)
    ) {
      return
    }
    await fastify.verifySessionCookie.call(fastify, request, reply)
  })

  fastify.get('/', () => {
    return { name: 'Etepea API', status: 'running' }
  })

  await fastify.register(healthcheckRouter)
  await fastify.register(demoRequestRouter, { prefix: DEMO_REQUEST_URL })
  await fastify.register(legacyAppointmentIngestRouter, {
    prefix: LEGACY_RDV_URL,
  })
  await fastify.register(authRouter, { prefix: '/auth' })
  await fastify.register(meRouter, { prefix: '/me' })
  await fastify.register(patientSpaceRouter, { prefix: PATIENT_PREFIX })
  await fastify.register(tenantRoutes, { prefix: TENANT_PREFIX })
  await fastify.register(establishmentAdminRoutes, {
    prefix: '/e/:establishmentId/admin',
  })
  await fastify.register(superAdminRoutes, { prefix: SUPER_ADMIN_PREFIX })
}

export { routes }
