import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod/v4'

import { withArchived } from '../schemas/index'
import {
  type CreateServiceFieldCategoryBody,
  createServiceFieldCategorySchema,
  type MoveBuiltInFieldBody,
  type MoveBuiltInFieldParams,
  moveBuiltInFieldSchema,
  type ReorderServiceFieldCategoriesBody,
  reorderServiceFieldCategoriesSchema,
  type SetBuiltInFieldWidthBody,
  serviceFieldCategoriesResponseSchema,
  serviceFieldCategoryResponseSchema,
  setBuiltInFieldWidthSchema,
  type UpdateServiceFieldCategoryBody,
  type UpdateServiceFieldCategoryParams,
  updateServiceFieldCategoryByIdSchema,
} from '../schemas/serviceFieldCategory.schema'

const serviceFieldCategoryRouter: FastifyPluginAsync = (fastify) => {
  const { iocContainer } = fastify
  const { serviceFieldCategoryDomain } = iocContainer

  // Get all (actives et supprimees) : pose les deux categories a date si elles n'existent pas encore.
  fastify.get(
    '/',
    {
      schema: { response: { 200: serviceFieldCategoriesResponseSchema } },
      config: { permission: 'referentials:read' },
    },
    async () => (await serviceFieldCategoryDomain.findAll()).map(withArchived),
  )

  // Create (en fin d'ordre)
  fastify.post<{ Body: CreateServiceFieldCategoryBody }>(
    '/',
    {
      schema: {
        body: createServiceFieldCategorySchema,
        response: { 201: serviceFieldCategoryResponseSchema },
      },
      config: { permission: 'patient-form:write' },
    },
    async (request, reply) => {
      const created = await serviceFieldCategoryDomain.create(
        request.body.label,
      )
      reply.code(201)
      return withArchived(created)
    },
  )

  // Update (label, suppression) — refuse la suppression d'une categorie a date ou non vide
  fastify.patch<{
    Params: UpdateServiceFieldCategoryParams
    Body: UpdateServiceFieldCategoryBody
  }>(
    '/:categoryID',
    {
      schema: {
        ...updateServiceFieldCategoryByIdSchema,
        response: {
          200: serviceFieldCategoryResponseSchema,
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'patient-form:write' },
    },
    async (request) => {
      const { categoryID } = request.params
      return withArchived(
        await serviceFieldCategoryDomain.update(categoryID, request.body),
      )
    },
  )

  // Reordonne les categories (jeu complet, supprimees comprises)
  // Déplace un champ natif vers un onglet, ou le retire de la fiche (categoryId null)
  fastify.put<{ Params: MoveBuiltInFieldParams; Body: MoveBuiltInFieldBody }>(
    '/built-in-fields/:key',
    {
      schema: { ...moveBuiltInFieldSchema, response: { 204: z.null() } },
      config: { permission: 'patient-form:write' },
    },
    async (request, reply) => {
      await serviceFieldCategoryDomain.moveBuiltInField(
        request.params.key,
        request.body.categoryId,
      )
      reply.code(204).send()
    },
  )

  // Largeur d'un champ natif sur la fiche ; null revient au défaut de son type
  fastify.put<{
    Params: MoveBuiltInFieldParams
    Body: SetBuiltInFieldWidthBody
  }>(
    '/built-in-fields/:key/width',
    {
      schema: { ...setBuiltInFieldWidthSchema, response: { 204: z.null() } },
      config: { permission: 'patient-form:write' },
    },
    async (request, reply) => {
      await serviceFieldCategoryDomain.setBuiltInFieldWidth(
        request.params.key,
        request.body.fullWidth,
      )
      reply.code(204).send()
    },
  )

  fastify.put<{ Body: ReorderServiceFieldCategoriesBody }>(
    '/order',
    {
      schema: {
        body: reorderServiceFieldCategoriesSchema,
        response: { 204: z.null() },
      },
      config: { permission: 'patient-form:write' },
    },
    async (request, reply) => {
      await serviceFieldCategoryDomain.reorder(request.body.ids)
      reply.code(204).send()
    },
  )

  return Promise.resolve()
}

export { serviceFieldCategoryRouter }
