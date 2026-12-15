import fastifyAccepts from '@fastify/accepts'
import fastifyCors, { type FastifyCorsOptions } from '@fastify/cors'
import fastifyHelmet from '@fastify/helmet'
import fastifyRateLimit from '@fastify/rate-limit'
import type { FastifyInstance, FastifyPluginAsync } from 'fastify'
import fastifyGracefulShutdown from 'fastify-graceful-shutdown'
import fastifyPlugin from 'fastify-plugin'

import { DEMO_REQUEST_URL } from '../routes/demoRequest'
import { PATIENT_PREFIX } from '../routes/patientSpace'
import { registerPlugin } from '../util/fastify-plugin.registerer'
import { awilixPlugin } from './awilix.plugin'
import { cookiePlugin } from './cookie.plugin'
import { jwtPlugin } from './jwt.plugin'
import { ormPlugin } from './orm.plugin'
import { tenantPlugin } from './tenant.plugin'

const plugins: FastifyPluginAsync = fastifyPlugin(
  async (fastify: FastifyInstance) => {
    const { iocContainer, log } = fastify
    const { config } = iocContainer
    log.info('Registering plugins')
    const shutdownOptions = { timeout: 5000 }
    if (process.env.CI) {
      await registerPlugin(
        fastify,
        'gracefulShutdown',
        fastifyGracefulShutdown,
        shutdownOptions,
      )
    }
    if (config.cookieSecret) {
      await registerPlugin(fastify, 'cookie', cookiePlugin)
    }
    if (config.jwtSecret) {
      await registerPlugin(fastify, 'jwt', jwtPlugin)
    }
    await registerPlugin(fastify, 'helmet', fastifyHelmet, {})
    // Limite de débit globale (anti-abus). Les routes d'auth ont une limite
    // plus stricte via leur `config.rateLimit`.
    await registerPlugin(fastify, 'rateLimit', fastifyRateLimit, {
      max: 300,
      timeWindow: '1 minute',
    })
    await registerPlugin<FastifyCorsOptions>(fastify, 'cors', fastifyCors, {
      // Ne jamais refléter une origine arbitraire avec credentials: on retombe
      // sur l'URL du front (toujours définie) si CORS_ORIGIN est absent.
      // CORS_ORIGIN accepte plusieurs origines séparées par des virgules.
      // Le site vitrine n'a droit qu'à la demande de démo, sans cookies.
      // L'espace patient n'a droit qu'aux routes /patient, et elles à lui seul.
      delegator: (request, callback) => {
        const fromSite = request.url === DEMO_REQUEST_URL
        const fromPatient = request.url.startsWith(`${PATIENT_PREFIX}/`)
        const frontOrigin = (config.corsOrigin ?? config.frontUrl)
          .split(',')
          .map((origin) => origin.trim())
        callback(null, {
          origin: fromSite
            ? (config.siteUrl ?? false)
            : fromPatient
              ? config.patientUrl
              : frontOrigin,
          credentials: !fromSite,
          methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        })
      },
    })
    await registerPlugin(fastify, 'accepts', fastifyAccepts)
    await registerPlugin(fastify, 'awilix', awilixPlugin)
    await registerPlugin(fastify, 'tenant', tenantPlugin)
    await registerPlugin(fastify, 'orm', ormPlugin)

    log.info('All plugins registered')
  },
)

export { plugins }
