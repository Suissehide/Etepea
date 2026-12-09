import type { FastifyPluginAsync } from 'fastify'

import {
  type PatientAccessLogAdminParams,
  type PatientAccessLogQuery,
  type PatientAccessLogServiceParams,
  patientAccessLogAdminParamsSchema,
  patientAccessLogQuerySchema,
  patientAccessLogServiceParamsSchema,
  patientAccessLogsResponseSchema,
} from '../schemas/patientAccessLog.schema'

// Lire le journal n'est pas consulter le dossier : route exemptée (`EXEMPTED_PATIENT_ROUTES`), sinon
// le journal grossirait à chaque consultation de lui-même.
const patientAccessLogRouter: FastifyPluginAsync = (fastify) => {
  const { patientAccessLogDomain } = fastify.iocContainer

  fastify.get<{
    Params: PatientAccessLogServiceParams
    Querystring: PatientAccessLogQuery
  }>(
    '/',
    {
      schema: {
        params: patientAccessLogServiceParamsSchema,
        querystring: patientAccessLogQuerySchema,
        response: { 200: patientAccessLogsResponseSchema },
      },
      config: { permission: 'consultations:read' },
    },
    // `page`/`pageSize` recopiés à côté du `total`, comme les autres journaux.
    async (request) => {
      const { page, pageSize } = request.query
      const { data, total } =
        await patientAccessLogDomain.findByPatientInService(
          request.params.patientID,
          { page, pageSize },
        )
      return { data, total, page, pageSize }
    },
  )

  return Promise.resolve()
}

// Même journal pour tous les services de l'établissement. Paramètre `:patientID` gardé : la route est
// déclarée dans `EXEMPTED_ADMIN_PATIENT_ROUTES` car elle filtre une table d'audit sans lire le dossier.
const patientAccessLogAdminRouter: FastifyPluginAsync = (fastify) => {
  const { patientAccessLogDomain } = fastify.iocContainer

  fastify.get<{
    Params: PatientAccessLogAdminParams
    Querystring: PatientAccessLogQuery
  }>(
    '/',
    {
      schema: {
        params: patientAccessLogAdminParamsSchema,
        querystring: patientAccessLogQuerySchema,
        response: { 200: patientAccessLogsResponseSchema },
      },
      config: { permission: 'access-log:read' },
    },
    async (request) => {
      const { page, pageSize } = request.query
      const { data, total } =
        await patientAccessLogDomain.findByPatientInEstablishment(
          request.params.patientID,
          { page, pageSize },
        )
      return { data, total, page, pageSize }
    },
  )

  return Promise.resolve()
}

export { patientAccessLogAdminRouter, patientAccessLogRouter }
