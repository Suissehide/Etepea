import Boom from '@hapi/boom'
import type { FastifyPluginAsync } from 'fastify'

import {
  type SignInInput,
  signInResponseSchema,
  signInSchema,
} from '../../schemas/auth.schema'
import { poserCookiesSession } from './session-cookies'

const signInRouter: FastifyPluginAsync = (fastify) => {
  const { iocContainer } = fastify
  const { authDomain, logger } = iocContainer

  fastify.post<{ Body: SignInInput }>(
    '/',
    {
      schema: {
        body: signInSchema,
        response: {
          201: signInResponseSchema,
        },
      },
      config: {
        // Anti brute-force sur l'authentification.
        rateLimit: { max: 10, timeWindow: '1 minute' },
      },
    },
    async (request, reply) => {
      const { success, data, error } = signInSchema.safeParse(request.body)
      if (!success) {
        // Ne jamais logger le corps de requête (contient le mot de passe).
        logger.debug(`Invalid sign-in payload: ${error.message}`)
        throw Boom.badRequest(error)
      }
      const { email: inputEmail, password: inputPassword, remember } = data

      const session = await authDomain.signIn(
        inputEmail,
        inputPassword,
        remember === true,
      )

      poserCookiesSession(reply, session)

      return session.me
    },
  )
  return Promise.resolve()
}

export { signInRouter }
