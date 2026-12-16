import Boom from '@hapi/boom'
import type { FastifyPluginAsync, FastifyRequest } from 'fastify'
import { z } from 'zod/v4'

import { hasPermission, PLANNING_VIEW } from '../../../../utils/permissions'
import {
  type ProgrammeType,
  programmeTypeSchema,
} from '../../../../utils/programme-type'
import { requireTenant } from '../plugins/tenant.plugin'
import { cuid } from '../schemas/id.schema'
import {
  type CreatePathwayTemplateBody,
  createPathwayTemplateSchema,
  type DeletePathwayTemplateByIdParams,
  deletePathwayTemplateByIdParamsSchema,
  type GetPathwayTemplateByIdParams,
  getPathwayTemplateByIdParamsSchema,
  pathwayTemplateResponseSchema,
  pathwayTemplatesResponseSchema,
  type SetPathwayTemplateDraftBody,
  setPathwayTemplateDraftSchema,
  type UpdatePathwayTemplateBody,
  type UpdatePathwayTemplateParams,
  updatePathwayTemplateByIdSchema,
} from '../schemas/pathwayTemplate.schema'

const libraryParamsSchema = z.object({ programmeId: z.string().max(80) })

// Importer crée aussi des thématiques : il faut les deux droits.
const assertCanImport = (request: FastifyRequest) => {
  if (!hasPermission(requireTenant(request), 'thematics:write')) {
    throw Boom.forbidden('Droit de modifier les thématiques requis')
  }
}

const pathwayTemplateRouter: FastifyPluginAsync = (fastify) => {
  const { iocContainer } = fastify
  const { pathwayTemplateDomain, logger } = iocContainer

  // Bibliothèque Etepea de programmes types (MDS-45).
  fastify.get(
    '/library',
    {
      schema: {
        response: {
          200: z.array(programmeTypeSchema.extend({ id: z.string() })),
        },
      },
      config: { permission: PLANNING_VIEW },
    },
    () => pathwayTemplateDomain.library(),
  )

  fastify.post<{ Params: z.infer<typeof libraryParamsSchema> }>(
    '/library/:programmeId/import',
    {
      schema: {
        params: libraryParamsSchema,
        response: { 201: pathwayTemplatesResponseSchema },
      },
      config: { permission: 'pathway-templates:write' },
    },
    async (request, reply) => {
      assertCanImport(request)
      const created = await pathwayTemplateDomain.importFromLibrary(
        request.params.programmeId,
      )
      reply.code(201)
      return created
    },
  )

  fastify.post<{ Body: ProgrammeType }>(
    '/import',
    {
      schema: {
        body: programmeTypeSchema,
        response: { 201: pathwayTemplatesResponseSchema },
      },
      config: { permission: 'pathway-templates:write' },
    },
    async (request, reply) => {
      assertCanImport(request)
      const created = await pathwayTemplateDomain.importProgramme(request.body)
      reply.code(201)
      return created
    },
  )

  fastify.get<{ Params: GetPathwayTemplateByIdParams }>(
    '/:pathwayTemplateID/export',
    {
      schema: {
        params: getPathwayTemplateByIdParamsSchema,
        response: { 200: programmeTypeSchema },
      },
      config: { permission: PLANNING_VIEW },
    },
    (request) =>
      pathwayTemplateDomain.exportProgramme(request.params.pathwayTemplateID),
  )

  // Get all
  fastify.get(
    '/',
    {
      schema: {
        response: {
          200: pathwayTemplatesResponseSchema,
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: PLANNING_VIEW },
    },
    () => pathwayTemplateDomain.findAll(),
  )

  // Get by ID
  fastify.get<{ Params: GetPathwayTemplateByIdParams }>(
    '/:pathwayTemplateID',
    {
      schema: {
        params: getPathwayTemplateByIdParamsSchema,
        response: {
          200: pathwayTemplateResponseSchema,
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: PLANNING_VIEW },
    },
    async (request) => {
      const { pathwayTemplateID } = request.params
      const pathwayTemplate =
        await pathwayTemplateDomain.findByID(pathwayTemplateID)
      if (!pathwayTemplate) {
        throw Boom.notFound('PathwayTemplate not found')
      }
      return pathwayTemplate
    },
  )

  // Create
  fastify.post<{ Body: CreatePathwayTemplateBody }>(
    '/',
    {
      schema: {
        body: createPathwayTemplateSchema,
        response: {
          201: pathwayTemplateResponseSchema,
        },
      },
      config: { permission: 'pathway-templates:write' },
    },
    async (request, reply) => {
      const pathwayTemplate = await pathwayTemplateDomain.create(request.body)
      reply.code(201)
      return pathwayTemplate
    },
  )

  // Duplicate
  fastify.post<{ Params: GetPathwayTemplateByIdParams }>(
    '/:pathwayTemplateID/duplicate',
    {
      schema: {
        params: getPathwayTemplateByIdParamsSchema,
        response: {
          201: pathwayTemplateResponseSchema,
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'pathway-templates:write' },
    },
    async (request, reply) => {
      const copy = await pathwayTemplateDomain.duplicate(
        request.params.pathwayTemplateID,
      )
      reply.code(201)
      return copy
    },
  )

  // Update
  fastify.patch<{
    Params: UpdatePathwayTemplateParams
    Body: UpdatePathwayTemplateBody
  }>(
    '/:pathwayTemplateID',
    {
      schema: {
        ...updatePathwayTemplateByIdSchema,
        response: {
          200: pathwayTemplateResponseSchema,
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'pathway-templates:write' },
    },
    async (request) => {
      const { pathwayTemplateID } = request.params
      const updated = await pathwayTemplateDomain.update(
        pathwayTemplateID,
        request.body,
      )
      if (!updated) {
        throw Boom.notFound('PathwayTemplate not found')
      }
      return updated
    },
  )

  // Publier, ou repasser en brouillon
  fastify.patch<{
    Params: GetPathwayTemplateByIdParams
    Body: SetPathwayTemplateDraftBody
  }>(
    '/:pathwayTemplateID/publication',
    {
      schema: {
        ...setPathwayTemplateDraftSchema,
        response: {
          200: pathwayTemplateResponseSchema,
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'pathway-templates:write' },
    },
    (request) =>
      pathwayTemplateDomain.setDraft(
        request.params.pathwayTemplateID,
        request.body.draft,
      ),
  )

  // Reorder
  fastify.patch<{ Body: { orderedIds: string[] } }>(
    '/reorder',
    {
      schema: {
        body: z.object({ orderedIds: z.array(cuid()) }),
        response: {
          204: z.null(),
        },
      },
      config: { permission: 'pathway-templates:write' },
    },
    async (request, reply) => {
      await pathwayTemplateDomain.reorder(request.body.orderedIds)
      reply.code(204).send()
    },
  )

  // Delete
  fastify.delete<{ Params: DeletePathwayTemplateByIdParams }>(
    '/:pathwayTemplateID',
    {
      schema: {
        params: deletePathwayTemplateByIdParamsSchema,
        response: {
          204: z.null(),
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'pathway-templates:write' },
    },
    async (request, reply) => {
      const { pathwayTemplateID } = request.params
      const deleted = await pathwayTemplateDomain.delete(pathwayTemplateID)
      if (!deleted) {
        logger.info('PathwayTemplate not found')
        throw Boom.notFound('PathwayTemplate not found')
      }
      reply.code(204).send()
    },
  )

  return Promise.resolve()
}

export { pathwayTemplateRouter }
