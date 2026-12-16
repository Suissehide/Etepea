import Boom from '@hapi/boom'
import type { FastifyPluginAsync } from 'fastify'

import { demoRequestMail } from '../../../../infra/mail/templates'
import {
  type DemoRequestInput,
  demoRequestSchema,
} from '../schemas/demoRequest.schema'

const DEMO_REQUEST_URL = '/demo-request'

// Formulaire du site vitrine : public, limité en débit, sans écriture en base.
const demoRequestRouter: FastifyPluginAsync = (fastify) => {
  const { mailer, config } = fastify.iocContainer

  fastify.post<{ Body: DemoRequestInput }>(
    '/',
    {
      schema: { body: demoRequestSchema },
      config: { rateLimit: { max: 5, timeWindow: '15 minutes' } },
    },
    async (request, reply) => {
      const { website, ...demo } = request.body
      if (website) {
        return await reply.code(204).send()
      }
      // Sans SMTP, le site affiche l'erreur et l'adresse de contact au lieu d'un faux « merci ».
      if (!mailer.enabled) {
        throw Boom.serverUnavailable('Envoi d’e-mails désactivé')
      }
      mailer.send(
        'demande de démo',
        demoRequestMail(config.demoRequestTo, demo),
      )
      return await reply.code(204).send()
    },
  )
  return Promise.resolve()
}

export { DEMO_REQUEST_URL, demoRequestRouter }
