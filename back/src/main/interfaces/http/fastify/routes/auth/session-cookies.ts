import type { CookieSerializeOptions } from '@fastify/cookie'
import type { FastifyReply } from 'fastify'

// `maxAge` de @fastify/cookie est en secondes (l'ancien code passait des millisecondes).
const JOUR = 60 * 60 * 24

const cookieOptions: CookieSerializeOptions = {
  path: '/',
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax', // strict
}

// Sans « Rester connecté », cookies de session : ils disparaissent à la fermeture du
// navigateur (poste partagé d'un service). Avec, ils durent autant que le jeton de
// renouvellement (30 jours).
export const poserCookiesSession = (
  reply: FastifyReply,
  {
    accessToken,
    refreshToken,
    remember,
  }: { accessToken: string; refreshToken: string; remember: boolean },
) =>
  reply
    .setCookie('access_token', accessToken, {
      ...cookieOptions,
      ...(remember ? { maxAge: 60 * 15 } : {}),
    })
    .setCookie('refresh_token', refreshToken, {
      ...cookieOptions,
      ...(remember ? { maxAge: 30 * JOUR } : {}),
    })
