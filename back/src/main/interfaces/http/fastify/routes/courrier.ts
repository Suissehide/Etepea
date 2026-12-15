import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod/v4'

import {
  createLetterTemplateSchema,
  createPatientDocumentSchema,
  letterTemplateParamsSchema,
  letterTemplateResponseSchema,
  listLetterTemplatesQuerySchema,
  patientDocumentParamsSchema,
  patientDocumentResponseSchema,
  updateLetterTemplateSchema,
} from '../schemas/courrier.schema'

// Courriers types du service (MDS-41), gérés par qui gère les modèles de diagnostic.
const letterTemplateRouter: FastifyPluginAsync = (fastify) => {
  const { courrierDomain } = fastify.iocContainer

  fastify.get<{ Querystring: z.infer<typeof listLetterTemplatesQuerySchema> }>(
    '/',
    {
      schema: {
        querystring: listLetterTemplatesQuerySchema,
        response: { 200: z.array(letterTemplateResponseSchema) },
      },
      config: { permission: 'referentials:read' },
    },
    (request) => courrierDomain.findTemplates(request.query.archived),
  )

  fastify.post<{ Body: z.infer<typeof createLetterTemplateSchema> }>(
    '/',
    {
      schema: {
        body: createLetterTemplateSchema,
        response: { 201: letterTemplateResponseSchema },
      },
      config: { permission: 'diagnostic-templates:write' },
    },
    async (request, reply) => {
      const template = await courrierDomain.createTemplate(request.body)
      reply.code(201)
      return template
    },
  )

  fastify.patch<{
    Params: z.infer<typeof letterTemplateParamsSchema>
    Body: z.infer<typeof updateLetterTemplateSchema>
  }>(
    '/:templateId',
    {
      schema: {
        params: letterTemplateParamsSchema,
        body: updateLetterTemplateSchema,
        response: {
          200: letterTemplateResponseSchema,
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'diagnostic-templates:write' },
    },
    (request) =>
      courrierDomain.updateTemplate(request.params.templateId, request.body),
  )

  return Promise.resolve()
}

// Courriers générés, rangés dans le dossier : contenu clinique.
const patientDocumentRouter: FastifyPluginAsync = (fastify) => {
  const { courrierDomain } = fastify.iocContainer

  fastify.get<{ Params: z.infer<typeof patientDocumentParamsSchema> }>(
    '/',
    {
      schema: {
        params: patientDocumentParamsSchema,
        response: { 200: z.array(patientDocumentResponseSchema) },
      },
      config: { permission: 'clinical:read' },
    },
    (request) => courrierDomain.findDocuments(request.params.patientID),
  )

  fastify.post<{
    Params: z.infer<typeof patientDocumentParamsSchema>
    Body: z.infer<typeof createPatientDocumentSchema>
  }>(
    '/',
    {
      schema: {
        params: patientDocumentParamsSchema,
        body: createPatientDocumentSchema,
        response: { 201: patientDocumentResponseSchema },
      },
      config: { permission: 'clinical:write' },
    },
    async (request, reply) => {
      const document = await courrierDomain.createDocument(
        request.params.patientID,
        request.body,
        request.user.userID,
      )
      reply.code(201)
      return document
    },
  )

  return Promise.resolve()
}

export { letterTemplateRouter, patientDocumentRouter }
