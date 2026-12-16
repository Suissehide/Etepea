import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod/v4'

import {
  correspondentParamsSchema,
  correspondentPatientResponseSchema,
  correspondentResponseSchema,
  createCorrespondentSchema,
  createPatientCorrespondentSchema,
  listCorrespondentsQuerySchema,
  patientCorrespondentLinkParamsSchema,
  patientCorrespondentParamsSchema,
  patientCorrespondentResponseSchema,
  updateCorrespondentSchema,
  updatePatientCorrespondentSchema,
} from '../schemas/correspondent.schema'

const introuvable = { 404: z.object({ message: z.string() }) }
const conflit = { 409: z.object({ message: z.string() }) }

// Carnet des correspondants du service : qui écrit un courrier peut y ajouter un médecin.
const correspondentRouter: FastifyPluginAsync = (fastify) => {
  const { correspondentDomain } = fastify.iocContainer

  fastify.get<{ Querystring: z.infer<typeof listCorrespondentsQuerySchema> }>(
    '/',
    {
      schema: {
        querystring: listCorrespondentsQuerySchema,
        response: { 200: z.array(correspondentResponseSchema) },
      },
      config: { permission: 'clinical:read' },
    },
    (request) => correspondentDomain.findAll(request.query.archived),
  )

  fastify.post<{ Body: z.infer<typeof createCorrespondentSchema> }>(
    '/',
    {
      schema: {
        body: createCorrespondentSchema,
        response: { 201: correspondentResponseSchema },
      },
      config: { permission: 'clinical:write' },
    },
    async (request, reply) => {
      const correspondent = await correspondentDomain.create(request.body)
      reply.code(201)
      return correspondent
    },
  )

  fastify.patch<{
    Params: z.infer<typeof correspondentParamsSchema>
    Body: z.infer<typeof updateCorrespondentSchema>
  }>(
    '/:correspondentId',
    {
      schema: {
        params: correspondentParamsSchema,
        body: updateCorrespondentSchema,
        response: { 200: correspondentResponseSchema, ...introuvable },
      },
      config: { permission: 'clinical:write' },
    },
    (request) =>
      correspondentDomain.update(request.params.correspondentId, request.body),
  )

  // Les dossiers d'un correspondant : nom des patients et rôle, sans contenu clinique.
  fastify.get<{ Params: z.infer<typeof correspondentParamsSchema> }>(
    '/:correspondentId/patients',
    {
      schema: {
        params: correspondentParamsSchema,
        response: {
          200: z.array(correspondentPatientResponseSchema),
          ...introuvable,
        },
      },
      config: { permission: 'clinical:read' },
    },
    (request) =>
      correspondentDomain.findPatients(request.params.correspondentId),
  )

  return Promise.resolve()
}

// Correspondants d'un dossier.
const patientCorrespondentRouter: FastifyPluginAsync = (fastify) => {
  const { correspondentDomain } = fastify.iocContainer

  fastify.get<{ Params: z.infer<typeof patientCorrespondentParamsSchema> }>(
    '/',
    {
      schema: {
        params: patientCorrespondentParamsSchema,
        response: { 200: z.array(patientCorrespondentResponseSchema) },
      },
      config: { permission: 'clinical:read' },
    },
    (request) => correspondentDomain.findForPatient(request.params.patientID),
  )

  fastify.post<{
    Params: z.infer<typeof patientCorrespondentParamsSchema>
    Body: z.infer<typeof createPatientCorrespondentSchema>
  }>(
    '/',
    {
      schema: {
        params: patientCorrespondentParamsSchema,
        body: createPatientCorrespondentSchema,
        response: {
          201: patientCorrespondentResponseSchema,
          ...introuvable,
          ...conflit,
        },
      },
      config: { permission: 'clinical:write' },
    },
    async (request, reply) => {
      const lien = await correspondentDomain.link(
        request.params.patientID,
        request.body,
        request.user.userID,
      )
      reply.code(201)
      return lien
    },
  )

  fastify.patch<{
    Params: z.infer<typeof patientCorrespondentLinkParamsSchema>
    Body: z.infer<typeof updatePatientCorrespondentSchema>
  }>(
    '/:linkId',
    {
      schema: {
        params: patientCorrespondentLinkParamsSchema,
        body: updatePatientCorrespondentSchema,
        response: { 200: patientCorrespondentResponseSchema, ...introuvable },
      },
      config: { permission: 'clinical:write' },
    },
    (request) =>
      correspondentDomain.updateLink(
        request.params.patientID,
        request.params.linkId,
        request.body,
        request.user.userID,
      ),
  )

  fastify.delete<{
    Params: z.infer<typeof patientCorrespondentLinkParamsSchema>
  }>(
    '/:linkId',
    {
      schema: {
        params: patientCorrespondentLinkParamsSchema,
        response: { 204: z.null(), ...introuvable },
      },
      config: { permission: 'clinical:write' },
    },
    async (request, reply) => {
      await correspondentDomain.unlink(
        request.params.patientID,
        request.params.linkId,
        request.user.userID,
      )
      reply.code(204).send()
    },
  )

  return Promise.resolve()
}

export { correspondentRouter, patientCorrespondentRouter }
