import type http from 'node:http'
import type {
  FastifyInstance,
  FastifyListenOptions,
  FastifyServerOptions,
} from 'fastify'
import Fastify, { LogController } from 'fastify'
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod'

import type { PinoLogger } from '../../../infra/logger/pino/pino-logger'
import type { IocContainer } from '../../../types/application/ioc'
import type { HttpServer } from '../../../types/interfaces/http/server'
import { toLocalhostIfLinux } from '../../../utils/url-helper'
import { buildErrorHandler } from './errors/error.handler'
import { boomErrorNormalizer } from './errors/normalizers/boom.error.normalizer'
import { fastifyErrorNormalizer } from './errors/normalizers/fastify.error.normalizer'
import { plugins } from './plugins'
import { routes } from './routes'
import { notFoundHandler } from './util/not-found.handler'
import { incomingRequestLog, requestCompletedLog } from './util/request-log'

declare module 'fastify' {
  export interface FastifyInstance {
    iocContainer: IocContainer
  }
}

class FastifyHttpServer implements HttpServer {
  private readonly fastify: FastifyInstance
  private _baseUrl!: string

  get baseUrl(): string | undefined {
    return this._baseUrl
  }

  get instance(): FastifyInstance {
    return this.fastify
  }

  constructor(iocContainer: IocContainer) {
    const pino = iocContainer.logger as PinoLogger

    const fastifyOptions: FastifyServerOptions = {
      loggerInstance: pino.pinoLogger,
      logController: new LogController({ disableRequestLogging: true }),
      exposeHeadRoutes: false,
      forceCloseConnections: 'idle',
      requestTimeout: 3000,
      // Confiance par plage d'adresses, pas par position : avec `trustProxy: 1`, un appelant direct
      // forgeait son `X-Forwarded-For` et contournait la limite de débit (trust-proxy.test.ts).
      // L'en-tête n'est lu que si le pair TCP est privé, loopback ou link-local.
      // Réserve : un appelant qui atteint le port publié de l'hôte arrive avec une adresse privée.
      trustProxy: 'loopback,linklocal,uniquelocal',
    }

    this.fastify = Fastify(fastifyOptions)
    this.fastify.setValidatorCompiler(validatorCompiler)
    this.fastify.setSerializerCompiler(serializerCompiler)
    this.fastify.withTypeProvider<ZodTypeProvider>()
    this.fastify.iocContainer = iocContainer
  }

  async configure(): Promise<void> {
    const fastify = this.fastify
    const { log } = fastify
    fastify.addHook('onRoute', (routeOptions) => {
      log.debug(
        `Registered route: ${routeOptions.method.toString()} ${routeOptions.url}`,
      )
    })
    fastify.setNotFoundHandler(notFoundHandler)
    // Pas de normaliseur Prisma : le dernier normaliseur traite ces erreurs sans recopier leur message.
    fastify.setErrorHandler(
      buildErrorHandler(fastifyErrorNormalizer, boomErrorNormalizer),
    )
    fastify.addHook('onRequest', (request) => {
      log.debug(incomingRequestLog(request.id, request.method, request.url))
      return Promise.resolve()
    })
    fastify.addHook('onResponse', (request, reply) => {
      const { elapsedTime } = reply
      const time = Math.round(elapsedTime)
      log.info(
        requestCompletedLog(
          request.id,
          request.method,
          request.url,
          reply.statusCode,
          time,
        ),
      )
      return Promise.resolve()
    })
    await fastify.register(plugins)
    await fastify.register(routes)
    await fastify.ready()
    log.trace(`Plugins registration details:\n${fastify.printPlugins()}`)
  }

  async start(): Promise<void> {
    const fastify = this.fastify
    const { iocContainer, log } = fastify
    const { config } = iocContainer
    const fastifyListenOptions: FastifyListenOptions = {
      ...(config.host && { host: config.host }),
      listenTextResolver: () => 'Server is listening',
      port: config.port,
    }
    log.trace(
      `Fastify listen options : ${JSON.stringify(fastifyListenOptions)}`,
    )
    const address = await fastify.listen(fastifyListenOptions)
    const baseUrl = toLocalhostIfLinux(address)
    log.info(`Server is ready: visit ${baseUrl}/`)
    this._baseUrl = baseUrl
  }

  async stop(): Promise<void> {
    const fastify = this.fastify
    const { log } = fastify
    log.info('Stopping server…')
    await fastify.close()
    log.trace('Server stopped')
  }

  getServer(): http.Server {
    return this.fastify.server
  }
}

export { FastifyHttpServer }
