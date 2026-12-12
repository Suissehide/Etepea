import type { CookieSerializeOptions } from '@fastify/cookie'
import type { FastifyPluginAsync } from 'fastify'
import HttpStatusCodes from 'http-status-codes'

const signOutRouter: FastifyPluginAsync = (fastify) => {
  const { authDomain } = fastify.iocContainer

  fastify.post('/', async (request, reply) => {
    await authDomain.signOut(request.cookies.refresh_token)
    const cookieOptions: CookieSerializeOptions = {
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
    }

    await reply
      .clearCookie('access_token', cookieOptions)
      .clearCookie('refresh_token', cookieOptions)
      .status(HttpStatusCodes.NO_CONTENT)
      .send()
  })

  return Promise.resolve()
}

export { signOutRouter }
