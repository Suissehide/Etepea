import { timingSafeEqual } from 'node:crypto'
import Boom from '@hapi/boom'
import type { FastifyPluginAsync, FastifyRequest } from 'fastify'

import { DEFAULT_ROLE_NAMES } from '../../../../utils/permissions'
import { requireTenant, VOIR_EN_TANT_QUE } from '../plugins/tenant.plugin'
import {
  type LegacyAppointmentBody,
  type LegacyAppointmentParams,
  type LegacyAppointmentPatch,
  legacyAppointmentBodySchema,
  legacyAppointmentParamsSchema,
  legacyAppointmentPatchSchema,
  legacyAppointmentResponseSchema,
  legacyAppointmentsResponseSchema,
} from '../schemas/legacyAppointment.schema'

const LEGACY_RDV_URL = '/legacy-appointments'

const sameToken = (given: string | undefined, expected: string): boolean => {
  const a = Buffer.from(given ?? '')
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

// Appelée par l'ancienne app (serveur à serveur) : jeton partagé, service fixé par la config.
const legacyAppointmentIngestRouter: FastifyPluginAsync = (fastify) => {
  const { config, legacyAppointmentRepository } = fastify.iocContainer

  fastify.post<{ Body: LegacyAppointmentBody }>(
    '/',
    {
      schema: { body: legacyAppointmentBodySchema },
      config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const {
        legacyRdvToken: token,
        legacyRdvEstablishmentId: establishmentId,
        legacyRdvServiceId: serviceId,
      } = config
      if (!(token && establishmentId && serviceId)) {
        throw Boom.notFound()
      }
      const header = request.headers['x-etepea-token']
      if (!sameToken(typeof header === 'string' ? header : undefined, token)) {
        throw Boom.unauthorized()
      }
      const { date, ...rest } = request.body
      const received = await legacyAppointmentRepository.receive(
        { establishmentId, serviceId },
        { ...rest, date: new Date(`${date}T00:00:00Z`) },
      )
      if (!received) {
        throw Boom.notFound()
      }
      return await reply.code(204).send()
    },
  )
  return Promise.resolve()
}

const legacyAppointmentRouter: FastifyPluginAsync = (fastify) => {
  const { legacyAppointmentRepository, serviceRoleRepository } =
    fastify.iocContainer

  // Page temporaire réservée au rôle Coordinateur (l'administrateur l'est implicitement), rôle simulé compris.
  const estCoordinateur = async (request: FastifyRequest) => {
    const tenant = requireTenant(request)
    const simule = request.headers[VOIR_EN_TANT_QUE]
    if (typeof simule === 'string') {
      const role = await serviceRoleRepository.findByID(simule)
      return role.name === DEFAULT_ROLE_NAMES.COORDINATEUR
    }
    if (tenant.establishmentRole === 'ADMIN') {
      return true
    }
    return (
      request.currentUser.establishmentMemberships
        .find((m) => m.establishmentId === tenant.establishmentId)
        ?.serviceMemberships.find((sm) => sm.serviceId === tenant.serviceId)
        ?.roleDef.name === DEFAULT_ROLE_NAMES.COORDINATEUR
    )
  }

  fastify.addHook('preHandler', async (request) => {
    if (
      !(
        (await legacyAppointmentRepository.isEnabled()) &&
        (await estCoordinateur(request))
      )
    ) {
      throw Boom.notFound()
    }
  })

  fastify.get(
    '/',
    {
      schema: { response: { 200: legacyAppointmentsResponseSchema } },
      config: { permission: 'appointment:create' },
    },
    () => legacyAppointmentRepository.findAll(),
  )

  fastify.patch<{
    Params: LegacyAppointmentParams
    Body: LegacyAppointmentPatch
  }>(
    '/:id',
    {
      schema: {
        params: legacyAppointmentParamsSchema,
        body: legacyAppointmentPatchSchema,
        response: { 200: legacyAppointmentResponseSchema },
      },
      config: { permission: 'appointment:create' },
    },
    (request) =>
      legacyAppointmentRepository.setReported(
        request.params.id,
        request.body.reported,
      ),
  )

  fastify.delete<{ Params: LegacyAppointmentParams }>(
    '/:id',
    {
      schema: { params: legacyAppointmentParamsSchema },
      config: { permission: 'appointment:create' },
    },
    async (request, reply) => {
      await legacyAppointmentRepository.delete(request.params.id)
      return await reply.code(204).send()
    },
  )
  return Promise.resolve()
}

export {
  LEGACY_RDV_URL,
  legacyAppointmentIngestRouter,
  legacyAppointmentRouter,
}
