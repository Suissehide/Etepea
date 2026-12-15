import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod/v4'

import {
  type CreateDiagnosticEducatifPresetBody,
  createDiagnosticEducatifPresetSchema,
  diagnosticEducatifPresetResponseSchema,
  diagnosticEducatifPresetsResponseSchema,
  type ListDiagnosticTemplatesQuery,
  listPresetsQuerySchema,
  type PresetParams,
  presetParamsSchema,
  type UpdateDiagnosticEducatifPresetBody,
  updateDiagnosticEducatifPresetSchema,
} from '../../schemas/diagnosticEducatif.schema'

// Bibliotheque Etepea des modeles de diagnostic educatif. Le drapeau `isSuperAdmin` ferme l'acces
// (super-admin.routes.ts) ; la permission ne sert qu'au garde-fou de demarrage.
const diagnosticPresetsRouter: FastifyPluginAsync = (fastify) => {
  const { diagnosticEducatifPresetDomain } = fastify.iocContainer
  const notFound = z.object({ message: z.string() })

  fastify.get<{ Querystring: ListDiagnosticTemplatesQuery }>(
    '/',
    {
      schema: {
        querystring: listPresetsQuerySchema,
        response: { 200: diagnosticEducatifPresetsResponseSchema },
      },
      config: { permission: 'establishments:manage' },
    },
    (request) => diagnosticEducatifPresetDomain.findAll(request.query.archived),
  )

  fastify.get<{ Params: PresetParams }>(
    '/:presetId',
    {
      schema: {
        params: presetParamsSchema,
        response: {
          200: diagnosticEducatifPresetResponseSchema,
          404: notFound,
        },
      },
      config: { permission: 'establishments:manage' },
    },
    (request) =>
      diagnosticEducatifPresetDomain.findByID(request.params.presetId),
  )

  fastify.post<{ Body: CreateDiagnosticEducatifPresetBody }>(
    '/',
    {
      schema: {
        body: createDiagnosticEducatifPresetSchema,
        response: {
          201: diagnosticEducatifPresetResponseSchema,
          404: notFound,
        },
      },
      config: { permission: 'establishments:manage' },
    },
    async (request, reply) => {
      const preset = await diagnosticEducatifPresetDomain.create(request.body)
      reply.code(201)
      return preset
    },
  )

  fastify.patch<{
    Params: PresetParams
    Body: UpdateDiagnosticEducatifPresetBody
  }>(
    '/:presetId',
    {
      schema: {
        params: presetParamsSchema,
        body: updateDiagnosticEducatifPresetSchema,
        response: {
          200: diagnosticEducatifPresetResponseSchema,
          404: notFound,
        },
      },
      config: { permission: 'establishments:manage' },
    },
    (request) =>
      diagnosticEducatifPresetDomain.update(
        request.params.presetId,
        request.body,
      ),
  )

  return Promise.resolve()
}

export { diagnosticPresetsRouter }
