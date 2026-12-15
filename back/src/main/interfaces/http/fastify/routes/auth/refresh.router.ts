import Boom from '@hapi/boom'
import type { FastifyPluginAsync } from 'fastify'

import { signInResponseSchema } from '../../schemas/auth.schema'
import { poserCookiesSession } from './session-cookies'

const refreshRouter: FastifyPluginAsync = (fastify) => {
  const { iocContainer } = fastify
  const { authDomain } = iocContainer

  fastify.post(
    '/',
    {
      schema: {
        response: {
          200: signInResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const refreshToken = request.cookies.refresh_token
      if (!refreshToken) {
        throw Boom.unauthorized('Missing refresh token')
      }
      const {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        remember,
        me,
      } = await authDomain.refresh(refreshToken)

      poserCookiesSession(reply, {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        remember,
      })

      return me
    },
  )
  return Promise.resolve()
}

export { refreshRouter }
