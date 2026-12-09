import type { FastifyPluginAsync } from 'fastify'

import {
  type AccessLinkConsumeInput,
  accessLinkConsumeResponseSchema,
  accessLinkConsumeSchema,
} from '../../schemas/auth.schema'

// Le jeton ne passe que dans le corps du POST, jamais dans une URL (access-link-token-leak.test.ts).
const accessLinkRouter: FastifyPluginAsync = (fastify) => {
  const { iocContainer } = fastify
  const { accessLinkDomain } = iocContainer

  fastify.post<{ Body: AccessLinkConsumeInput }>(
    '/consume',
    {
      schema: {
        body: accessLinkConsumeSchema,
        response: {
          200: accessLinkConsumeResponseSchema,
        },
      },
      config: {
        // Anti brute-force : un jeton se devine par force brute comme un mot de passe.
        rateLimit: { max: 10, timeWindow: '1 minute' },
      },
    },
    async (request) => {
      const { token, password } = request.body
      const { email } = await accessLinkDomain.consume(token, password)
      return { success: true, email }
    },
  )
  return Promise.resolve()
}

export { accessLinkRouter }
