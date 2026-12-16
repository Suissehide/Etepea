import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'

import {
  PORTAL_DOCUMENT_BODY_LIMIT,
  patientDocumentSchema,
  portalDocumentParamsSchema,
  portalInviteResponseSchema,
  portalInviteSchema,
  portalPatientParamsSchema,
  portalSettingsResponseSchema,
  portalSettingsSchema,
  portalShareDocumentSchema,
  portalStatusSchema,
} from '../schemas/patientSpace.schema'

// Côté soignant : inviter, révoquer, remettre des documents dans l'espace patient.
const patientPortalRouter: FastifyPluginAsyncZod = (fastify) => {
  const { patientSpaceDomain } = fastify.iocContainer

  fastify.get(
    '/:patientID',
    {
      schema: {
        params: portalPatientParamsSchema,
        response: { 200: portalStatusSchema },
      },
      config: { permission: 'patient:read' },
    },
    (request) => patientSpaceDomain.portalStatus(request.params.patientID),
  )

  fastify.post(
    '/:patientID/invite',
    {
      schema: {
        params: portalPatientParamsSchema,
        body: portalInviteSchema,
        response: { 200: portalInviteResponseSchema },
      },
      config: { permission: 'patient-portal:manage' },
    },
    (request) =>
      patientSpaceDomain.invite(request.params.patientID, {
        email: request.body.email,
        createdBy: request.currentUser.id,
      }),
  )

  fastify.post(
    '/:patientID/revoke',
    {
      schema: {
        params: portalPatientParamsSchema,
        response: { 200: portalStatusSchema },
      },
      config: { permission: 'patient-portal:manage' },
    },
    (request) => patientSpaceDomain.revoke(request.params.patientID),
  )

  fastify.post(
    '/:patientID/documents',
    {
      bodyLimit: PORTAL_DOCUMENT_BODY_LIMIT,
      schema: {
        params: portalPatientParamsSchema,
        body: portalShareDocumentSchema,
        response: { 201: patientDocumentSchema },
      },
      config: { permission: 'patient-portal:manage' },
    },
    async (request, reply) => {
      const document = await patientSpaceDomain.shareDocument(
        request.params.patientID,
        { ...request.body, sharedBy: request.currentUser.id },
      )
      reply.code(201)
      return document
    },
  )

  // Le PDF remis, relu par l'équipe (aperçu du tableau des documents).
  fastify.get(
    '/:patientID/documents/:documentId/file',
    {
      schema: { params: portalDocumentParamsSchema },
      config: { permission: 'patient:read' },
    },
    async (request, reply) => {
      const file = await patientSpaceDomain.staffDocumentFile(
        request.params.patientID,
        request.params.documentId,
      )
      return reply
        .header('Content-Type', file.mimeType)
        .header('Cache-Control', 'no-store')
        .send(Buffer.from(file.bytes))
    },
  )

  fastify.delete(
    '/:patientID/documents/:documentId',
    {
      schema: { params: portalDocumentParamsSchema },
      config: { permission: 'patient-portal:manage' },
    },
    async (request, reply) => {
      await patientSpaceDomain.deleteDocument(
        request.params.patientID,
        request.params.documentId,
      )
      return reply.code(204).send()
    },
  )

  return Promise.resolve()
}

// Réglages › Espace patient : ce que les patients du service voient.
const patientPortalSettingsRouter: FastifyPluginAsyncZod = (fastify) => {
  const { patientSpaceDomain } = fastify.iocContainer

  fastify.get(
    '/',
    {
      schema: { response: { 200: portalSettingsResponseSchema } },
      config: { permission: 'referentials:read' },
    },
    () => patientSpaceDomain.settings(),
  )

  fastify.put(
    '/',
    {
      schema: {
        body: portalSettingsSchema,
        response: { 200: portalSettingsResponseSchema },
      },
      config: { permission: 'patient-portal:manage' },
    },
    (request) => patientSpaceDomain.updateSettings(request.body),
  )

  return Promise.resolve()
}

export { patientPortalRouter, patientPortalSettingsRouter }
