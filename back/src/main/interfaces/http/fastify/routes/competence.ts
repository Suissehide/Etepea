import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod/v4'

import {
  type CompetenceParams,
  type CreateCompetenceBody,
  competenceParamsSchema,
  competenceResponseSchema,
  competencesResponseSchema,
  createCompetenceSchema,
  type ListCompetencesQuery,
  listCompetencesQuerySchema,
  type UpdateCompetenceBody,
  updateCompetenceSchema,
} from '../schemas/competence.schema'

// Référentiel de compétences du service (MDS-46) ; géré par qui gère les modèles de diagnostic.
const competenceRouter: FastifyPluginAsync = (fastify) => {
  const { competenceDomain } = fastify.iocContainer

  fastify.get<{ Querystring: ListCompetencesQuery }>(
    '/',
    {
      schema: {
        querystring: listCompetencesQuerySchema,
        response: { 200: competencesResponseSchema },
      },
      config: { permission: 'referentials:read' },
    },
    (request) => competenceDomain.findAll(request.query.archived),
  )

  fastify.post<{ Body: CreateCompetenceBody }>(
    '/',
    {
      schema: {
        body: createCompetenceSchema,
        response: { 201: competenceResponseSchema },
      },
      config: { permission: 'diagnostic-templates:write' },
    },
    async (request, reply) => {
      const competence = await competenceDomain.create(request.body)
      reply.code(201)
      return competence
    },
  )

  fastify.patch<{ Params: CompetenceParams; Body: UpdateCompetenceBody }>(
    '/:competenceId',
    {
      schema: {
        params: competenceParamsSchema,
        body: updateCompetenceSchema,
        response: {
          200: competenceResponseSchema,
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'diagnostic-templates:write' },
    },
    (request) =>
      competenceDomain.update(request.params.competenceId, request.body),
  )

  return Promise.resolve()
}

export { competenceRouter }
