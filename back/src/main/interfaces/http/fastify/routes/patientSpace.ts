import type { CookieSerializeOptions } from '@fastify/cookie'
import Boom from '@hapi/boom'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod/v4'

import type { PatientTokens } from '../../../../types/domain/patientSpace.domain.interface'
import type { PatientAccountEntity } from '../../../../types/infra/orm/repositories/patientSpace.repository.interface'
import {
  patientAbsenceSchema,
  patientAppointmentParamsSchema,
  patientAppointmentSchema,
  patientCaregiverInviteSchema,
  patientCaregiverParamsSchema,
  patientCaregiverSchema,
  patientCaregiverUpdateSchema,
  patientDocumentParamsSchema,
  patientDocumentSchema,
  patientLoginStartSchema,
  patientLogoParamsSchema,
  patientLogoSchema,
  patientMeSchema,
  patientParcoursSchema,
  patientRequestLinkSchema,
  patientStartLoginSchema,
  patientTermsSchema,
  patientVerifyCodeSchema,
} from '../schemas/patientSpace.schema'
import { patientReminderRouter } from './patientReminder'

declare module 'fastify' {
  export interface FastifyRequest {
    patientAccount?: PatientAccountEntity
  }
}

export const PATIENT_PREFIX = '/patient'
const PATIENT_AUTH_PREFIX = `${PATIENT_PREFIX}/auth/`
// Seules routes accessibles avant l'accord sur les conditions.
const BEFORE_TERMS = new Set([
  `${PATIENT_PREFIX}/me`,
  `${PATIENT_PREFIX}/me/terms`,
])

// Cookies distincts de ceux du soignant, limités aux routes /patient : un soignant qui ouvre
// l'espace patient dans le même navigateur garde sa session.
const ACCESS_COOKIE = 'patient_access_token'
const REFRESH_COOKIE = 'patient_refresh_token'
const cookieOptions: CookieSerializeOptions = {
  path: PATIENT_PREFIX,
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
}

const setSession = (reply: FastifyReply, tokens: PatientTokens) =>
  reply
    .setCookie(ACCESS_COOKIE, tokens.accessToken, {
      ...cookieOptions,
      maxAge: 15 * 60,
    })
    .setCookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60,
    })

const clearSession = (reply: FastifyReply) =>
  reply
    .clearCookie(ACCESS_COOKIE, cookieOptions)
    .clearCookie(REFRESH_COOKIE, cookieOptions)

const accountOf = (request: FastifyRequest): PatientAccountEntity => {
  if (!request.patientAccount) {
    throw Boom.unauthorized()
  }
  return request.patientAccount
}

// Neutre et sans nom de service : le fichier se lit par-dessus l'épaule.
const safeFileName = (name: string) =>
  name.replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'document.pdf'

const patientAuthRouter: FastifyPluginAsyncZod = (fastify) => {
  const { patientSpaceDomain } = fastify.iocContainer

  fastify.post(
    '/request',
    {
      schema: { body: patientRequestLinkSchema },
      config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      await patientSpaceDomain.requestLink(request.body.email)
      return reply.code(204).send()
    },
  )

  fastify.post(
    '/link',
    {
      schema: {
        body: patientStartLoginSchema,
        response: { 200: patientLoginStartSchema },
      },
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    (request) => patientSpaceDomain.startLogin(request.body.token),
  )

  fastify.post(
    '/code',
    {
      schema: {
        body: patientVerifyCodeSchema,
        response: { 200: patientMeSchema },
      },
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const { me, ...tokens } = await patientSpaceDomain.verifyCode(
        request.body.token,
        request.body.code,
      )
      setSession(reply, tokens)
      return me
    },
  )

  fastify.post(
    '/refresh',
    {
      schema: { response: { 200: patientMeSchema } },
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const refreshToken = request.cookies[REFRESH_COOKIE]
      if (!refreshToken) {
        throw Boom.unauthorized('Missing refresh token')
      }
      const { me, ...tokens } = await patientSpaceDomain.refresh(refreshToken)
      setSession(reply, tokens)
      return me
    },
  )

  fastify.post('/sign-out', async (request, reply) => {
    const token = request.cookies[ACCESS_COOKIE]
    const account = token
      ? await patientSpaceDomain.authenticate(token).catch(() => null)
      : null
    if (account) {
      await patientSpaceDomain.signOut(account)
    }
    return clearSession(reply).code(204).send()
  })

  return Promise.resolve()
}

const patientSpaceRouter: FastifyPluginAsyncZod = async (fastify) => {
  const { patientSpaceDomain } = fastify.iocContainer

  // Garde de session patient : un jeton soignant n'a pas l'audience `patient`, il est refusé.
  fastify.addHook('onRequest', async (request) => {
    const url = request.routeOptions.url ?? request.url
    if (url.startsWith(PATIENT_AUTH_PREFIX)) {
      return
    }
    const token = request.cookies[ACCESS_COOKIE]
    if (!token) {
      throw Boom.unauthorized('Missing patient session')
    }
    request.patientAccount = await patientSpaceDomain.authenticate(token)
    if (!(BEFORE_TERMS.has(url) || request.patientAccount.termsAcceptedAt)) {
      throw Boom.forbidden('Terms not accepted')
    }
  })

  await fastify.register(patientAuthRouter, { prefix: '/auth' })
  await fastify.register(patientReminderRouter)

  fastify.get(
    '/me',
    { schema: { response: { 200: patientMeSchema } } },
    (request) => patientSpaceDomain.me(accountOf(request)),
  )

  fastify.post(
    '/me/terms',
    {
      schema: { body: patientTermsSchema, response: { 200: patientMeSchema } },
    },
    (request) =>
      patientSpaceDomain.acceptTerms(accountOf(request), request.body.version),
  )

  // Renoncer à l'espace : coupe l'accès, le service pourra réinviter.
  fastify.delete('/me', async (request, reply) => {
    await patientSpaceDomain.renounce(accountOf(request))
    return clearSession(reply).code(204).send()
  })

  fastify.get(
    '/appointments',
    { schema: { response: { 200: z.array(patientAppointmentSchema) } } },
    (request) => patientSpaceDomain.appointments(accountOf(request)),
  )

  fastify.get(
    '/parcours',
    { schema: { response: { 200: z.array(patientParcoursSchema) } } },
    (request) => patientSpaceDomain.parcours(accountOf(request)),
  )

  fastify.post(
    '/appointments/:appointmentId/absence',
    {
      schema: {
        params: patientAppointmentParamsSchema,
        body: patientAbsenceSchema,
        response: { 200: patientAppointmentSchema },
      },
    },
    (request) =>
      patientSpaceDomain.announceAbsence(accountOf(request), {
        serviceId: request.body.serviceId,
        appointmentId: request.params.appointmentId,
        note: request.body.note || null,
      }),
  )

  fastify.get(
    '/services/:serviceId/logo',
    {
      schema: {
        params: patientLogoParamsSchema,
        response: { 200: patientLogoSchema },
      },
    },
    (request) =>
      patientSpaceDomain.logo(accountOf(request), request.params.serviceId),
  )

  fastify.get(
    '/proches',
    { schema: { response: { 200: z.array(patientCaregiverSchema) } } },
    (request) => patientSpaceDomain.caregivers(accountOf(request)),
  )

  fastify.post(
    '/proches',
    {
      schema: {
        body: patientCaregiverInviteSchema,
        response: { 200: z.array(patientCaregiverSchema) },
      },
      config: { rateLimit: { max: 10, timeWindow: '1 hour' } },
    },
    (request) =>
      patientSpaceDomain.inviteCaregiver(accountOf(request), {
        ...request.body,
        relation: request.body.relation || null,
      }),
  )

  fastify.patch(
    '/proches/:caregiverId',
    {
      schema: {
        params: patientCaregiverParamsSchema,
        body: patientCaregiverUpdateSchema,
        response: { 200: z.array(patientCaregiverSchema) },
      },
    },
    (request) =>
      patientSpaceDomain.updateCaregiver(
        accountOf(request),
        request.params.caregiverId,
        request.body.scopes,
      ),
  )

  fastify.delete(
    '/proches/:caregiverId',
    {
      schema: {
        params: patientCaregiverParamsSchema,
        response: { 200: z.array(patientCaregiverSchema) },
      },
    },
    (request) =>
      patientSpaceDomain.removeCaregiver(
        accountOf(request),
        request.params.caregiverId,
      ),
  )

  fastify.get(
    '/documents',
    { schema: { response: { 200: z.array(patientDocumentSchema) } } },
    (request) => patientSpaceDomain.documents(accountOf(request)),
  )

  fastify.get(
    '/documents/:serviceId/:documentId/file',
    { schema: { params: patientDocumentParamsSchema } },
    async (request, reply) => {
      const file = await patientSpaceDomain.documentFile(
        accountOf(request),
        request.params.serviceId,
        request.params.documentId,
      )
      return reply
        .header('Content-Type', file.mimeType)
        .header(
          'Content-Disposition',
          `inline; filename="${safeFileName(file.fileName)}"`,
        )
        .header('Cache-Control', 'no-store')
        .send(Buffer.from(file.bytes))
    },
  )
}

export { patientSpaceRouter }
