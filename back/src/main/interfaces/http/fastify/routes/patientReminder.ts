import Boom from '@hapi/boom'
import type { FastifyRequest } from 'fastify'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'

import {
  patientPushEndpointSchema,
  patientPushSubscriptionSchema,
  patientRemindersInputSchema,
  patientRemindersSchema,
} from '../schemas/patientReminder.schema'

// Enregistré dans patientSpaceRouter : sa garde de session et de conditions s'applique.
const accountOf = (request: FastifyRequest) => {
  if (!request.patientAccount) {
    throw Boom.unauthorized()
  }
  return request.patientAccount
}

const patientReminderRouter: FastifyPluginAsyncZod = (fastify) => {
  const { patientReminderDomain } = fastify.iocContainer

  fastify.get(
    '/me/reminders',
    { schema: { response: { 200: patientRemindersSchema } } },
    (request) => patientReminderDomain.reminders(accountOf(request)),
  )

  fastify.put(
    '/me/reminders',
    {
      schema: {
        body: patientRemindersInputSchema,
        response: { 200: patientRemindersSchema },
      },
    },
    (request) =>
      patientReminderDomain.updateReminders(accountOf(request), request.body),
  )

  fastify.put(
    '/me/push',
    {
      schema: { body: patientPushSubscriptionSchema },
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const { endpoint, keys } = request.body
      await patientReminderDomain.subscribe(accountOf(request), {
        endpoint,
        ...keys,
      })
      return reply.code(204).send()
    },
  )

  fastify.delete(
    '/me/push',
    { schema: { body: patientPushEndpointSchema } },
    async (request, reply) => {
      await patientReminderDomain.unsubscribe(
        accountOf(request),
        request.body.endpoint,
      )
      return reply.code(204).send()
    },
  )

  return Promise.resolve()
}

export { patientReminderRouter }
