import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod/v4'

import {
  type CreateSubThematicBody,
  createSubThematicSchema,
  type ListSubThematicsQuery,
  listSubThematicsQuerySchema,
  type SubThematicParams,
  subThematicParamsSchema,
  subThematicResponseSchema,
  subThematicsResponseSchema,
  type UpdateSubThematicBody,
  updateSubThematicSchema,
} from '../schemas/subThematic.schema'

const notFound = { 404: z.object({ message: z.string() }) }

const subThematicRouter: FastifyPluginAsync = (fastify) => {
  const { subThematicRepository } = fastify.iocContainer

  fastify.get<{ Querystring: ListSubThematicsQuery }>(
    '/',
    {
      schema: {
        querystring: listSubThematicsQuerySchema,
        response: { 200: subThematicsResponseSchema },
      },
      config: { permission: 'referentials:read' },
    },
    (request) => subThematicRepository.findAll(request.query.archived),
  )

  fastify.post<{ Body: CreateSubThematicBody }>(
    '/',
    {
      schema: {
        body: createSubThematicSchema,
        response: { 201: subThematicResponseSchema },
      },
      config: { permission: 'thematics:write' },
    },
    async (request, reply) => {
      reply.code(201)
      return await subThematicRepository.create(request.body)
    },
  )

  // `{ archived: false }` restaure.
  fastify.patch<{ Params: SubThematicParams; Body: UpdateSubThematicBody }>(
    '/:subThematicID',
    {
      schema: {
        params: subThematicParamsSchema,
        body: updateSubThematicSchema,
        response: { 200: subThematicResponseSchema, ...notFound },
      },
      config: { permission: 'thematics:write' },
    },
    (request) =>
      subThematicRepository.update(request.params.subThematicID, request.body),
  )

  fastify.delete<{ Params: SubThematicParams }>(
    '/:subThematicID',
    {
      schema: {
        params: subThematicParamsSchema,
        response: { 204: z.null(), ...notFound },
      },
      config: { permission: 'thematics:write' },
    },
    async (request, reply) => {
      await subThematicRepository.update(request.params.subThematicID, {
        archived: true,
      })
      reply.code(204).send()
    },
  )

  return Promise.resolve()
}

export { subThematicRouter }
