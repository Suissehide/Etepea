import Boom from '@hapi/boom'
import type { onRequestAsyncHookHandler } from 'fastify'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'

import { assertRoutePermission } from '../plugins/tenant.plugin'
import { accessLogRouter } from './super-admin/access-log'
import { diagnosticPresetsRouter } from './super-admin/diagnostic-presets'
import { establishmentsRouter } from './super-admin/establishments'
import { grantsRouter } from './super-admin/grants'
import { pdfDesignPresetsRouter } from './super-admin/pdf-design-presets'
import { usersRouter } from './super-admin/users'

// Partagée avec le garde-fou racine ci-dessous et l'enregistrement du plugin (routes/index.ts),
// pour qu'un futur renommage du préfixe ne puisse pas faire diverger les deux en silence.
export const SUPER_ADMIN_PREFIX = '/super-admin'

// Une route `/super-admin` enregistrée hors de `superAdminRoutes` échapperait à la permission et à
// `requireSuperAdmin`. Posé à la racine. Limite : Fastify ne permet pas de vérifier les crochets
// réellement hérités, seulement d'exiger une permission.
export const assertSuperAdminShapedRoute = (
  route: Parameters<typeof assertRoutePermission>[0],
): void => {
  if (route.url.startsWith(SUPER_ADMIN_PREFIX)) {
    assertRoutePermission(route)
  }
}

// 404, jamais 403 : ne pas révéler la zone.
export const requireSuperAdmin: onRequestAsyncHookHandler = (request) => {
  if (request.currentUser?.isSuperAdmin !== true) {
    throw Boom.notFound()
  }
  return Promise.resolve()
}

// Chaque routeur ici hérite du garde-fou de permission et de `requireSuperAdmin`.
const superAdminRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.addHook('onRoute', assertRoutePermission)
  fastify.addHook('onRequest', requireSuperAdmin)
  await fastify.register(establishmentsRouter, { prefix: '/establishments' })
  await fastify.register(usersRouter, { prefix: '/users' })
  await fastify.register(grantsRouter, { prefix: '/grants' })
  await fastify.register(accessLogRouter, { prefix: '/access-log' })
  await fastify.register(pdfDesignPresetsRouter, {
    prefix: '/pdf-design-presets',
  })
  await fastify.register(diagnosticPresetsRouter, {
    prefix: '/diagnostic-presets',
  })
}

export { superAdminRoutes }
