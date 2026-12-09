import Boom from '@hapi/boom'
import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod/v4'

import { hasPermission } from '../../../../utils/permissions'
import { requireTenant } from '../plugins/tenant.plugin'
import {
  appointmentsCountResponseSchema,
  type CreatePatientBody,
  createPatientSchema,
  type DeletePatientByIdParams,
  deletePatientByIdParamsSchema,
  type EnrollExistingPatientInPathwaysBody,
  type EnrollmentPreviewBody,
  type EnrollPatientInPathwaysBody,
  enrollExistingPatientInPathwaysSchema,
  enrollmentPreviewResponseSchema,
  enrollmentPreviewSchema,
  enrollmentResultSchema,
  enrollPatientInPathwaysSchema,
  type GetPatientByIdParams,
  getPatientByIdParamsSchema,
  type PatientPathwayParams,
  patientDetailResponseSchema,
  patientIdentitySearchResponseSchema,
  patientPathwayParamsSchema,
  patientPathwaysResponseSchema,
  patientResponseSchema,
  patientsResponseSchema,
  patientsWithTagsResponseSchema,
  type ReorderPatientPathwaysBody,
  removeFromPathwayResponseSchema,
  reorderPatientPathwaysBodySchema,
  type SearchPatientIdentityQuery,
  searchPatientIdentityQuerySchema,
  type UpdatePatientBody,
  type UpdatePatientParams,
  updatePatientByIdSchema,
} from '../schemas/patient.schema'

const patientRouter: FastifyPluginAsync = (fastify) => {
  const { iocContainer } = fastify
  const { patientDomain, logger } = iocContainer

  // Get all
  fastify.get(
    '/',
    {
      schema: {
        response: {
          200: patientsResponseSchema,
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'patient:read' },
    },
    () => {
      return patientDomain.findAll()
    },
  )

  // Export patients as Excel (must be before /:patientID)
  fastify.get(
    '/export',
    {
      schema: {
        querystring: z.object({
          search: z.string().optional(),
          pathwayTemplateTags: z
            .union([z.string(), z.array(z.string())])
            .optional(),
        }),
      },
      config: { permission: 'patient:read' },
    },
    async (request, reply) => {
      const { search, pathwayTemplateTags } = request.query as {
        search?: string
        pathwayTemplateTags?: string | string[]
      }

      const tags = pathwayTemplateTags
        ? Array.isArray(pathwayTemplateTags)
          ? pathwayTemplateTags
          : [pathwayTemplateTags]
        : []

      // Le Buffer échappe au `preSerialization` qui retire les champs cliniques : on décide ici des colonnes.
      const { servicePermissions, establishmentRole } = requireTenant(request)
      const { buffer, count } = await patientDomain.exportExcel(
        { search, pathwayTemplateTags: tags },
        {
          includeClinicalFields: hasPermission(
            { servicePermissions, establishmentRole },
            'clinical:read',
          ),
        },
      )
      // Sans identifiant de patient dans l'URL, seul ce point connaît le nombre de dossiers exportés pour le journal.
      request.patientExportCount = count

      const filename = `patients_${new Date().toISOString().slice(0, 10)}.xlsx`
      await reply
        .header(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        .header('Content-Disposition', `attachment; filename="${filename}"`)
        .send(buffer)
    },
  )

  // Recherche d'identité avant création, déclarée avant /:patientID. Même permission que la lecture :
  // la réponse ne porte aucun champ clinique. Le `select` du dépôt et le schéma de réponse se couvrent
  // l'un l'autre ; patient-search-identite.test.ts éprouve le corps HTTP réel.
  fastify.get<{ Querystring: SearchPatientIdentityQuery }>(
    '/search',
    {
      schema: {
        querystring: searchPatientIdentityQuerySchema,
        response: {
          200: patientIdentitySearchResponseSchema,
        },
      },
      config: { permission: 'patient:read' },
    },
    (request) => {
      const { firstName, lastName, birthDate } = request.query
      return patientDomain.searchByIdentity({ firstName, lastName, birthDate })
    },
  )

  // Get all with pathway template tags (must be before /:patientID)
  fastify.get(
    '/with-tags',
    {
      schema: {
        response: { 200: patientsWithTagsResponseSchema },
      },
      config: { permission: 'patient:read' },
    },
    () => patientDomain.findAllWithTags(),
  )

  // Read by ID
  fastify.get<{ Params: GetPatientByIdParams }>(
    '/:patientID',
    {
      schema: {
        params: getPatientByIdParamsSchema,
        response: {
          200: patientDetailResponseSchema,
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'patient:read' },
    },
    async (request) => {
      const { patientID } = request.params
      const patient = await patientDomain.findByID(patientID)
      if (!patient) {
        throw Boom.notFound('Patient not found')
      }
      return patient
    },
  )

  // Create
  fastify.post<{ Body: CreatePatientBody }>(
    '/',
    {
      schema: {
        body: createPatientSchema,
        response: {
          201: patientResponseSchema,
        },
      },
      config: { permission: 'patient:create' },
    },
    async (request, reply) => {
      const patient = await patientDomain.create(
        request.body,
        request.user.userID,
      )
      reply.code(201)
      return patient
    },
  )

  // Update
  fastify.patch<{ Params: UpdatePatientParams; Body: UpdatePatientBody }>(
    '/:patientID',
    {
      schema: {
        ...updatePatientByIdSchema,
        response: {
          200: patientResponseSchema,
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'patient:write' },
    },
    async (request) => {
      const { patientID } = request.params
      const updated = await patientDomain.update(
        patientID,
        request.body,
        request.user.userID,
      )
      if (!updated) {
        throw Boom.notFound('Patient not found')
      }
      return updated
    },
  )

  // Delete
  fastify.delete<{ Params: DeletePatientByIdParams }>(
    '/:patientID',
    {
      schema: {
        params: deletePatientByIdParamsSchema,
        response: {
          204: z.null(),
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'patient:delete' },
    },
    async (request, reply) => {
      const { patientID } = request.params
      const deleted = await patientDomain.delete(patientID, request.user.userID)
      if (!deleted) {
        logger.info('Patient not found')
        throw Boom.notFound('Patient not found')
      }
      reply.code(204).send()
    },
  )

  fastify.post<{ Body: EnrollPatientInPathwaysBody }>(
    '/enroll',
    {
      schema: {
        body: enrollPatientInPathwaysSchema,
        response: {
          201: enrollmentResultSchema,
          400: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'appointment:write' },
    },
    async (request, reply) => {
      const result = await patientDomain.enrollPatientInPathways(
        {
          patientData: request.body.patientData,
          startDate: request.body.startDate,
          pathways: request.body.pathways,
          optionalsWithinPrincipal: request.body.optionalsWithinPrincipal,
          optionalsAllowGaps: request.body.optionalsAllowGaps,
        },
        request.user.userID,
      )
      reply.code(201)
      return result
    },
  )

  fastify.post<{ Body: EnrollmentPreviewBody }>(
    '/enroll/preview',
    {
      schema: {
        body: enrollmentPreviewSchema,
        response: { 200: enrollmentPreviewResponseSchema },
      },
      config: { permission: 'appointment:write' },
    },
    (request) =>
      patientDomain.previewEnrollments(
        request.body.pathways,
        request.body.patientID,
        request.body.optionalsWithinPrincipal,
        request.body.optionalsAllowGaps,
      ),
  )

  fastify.post<{ Body: EnrollExistingPatientInPathwaysBody }>(
    '/:patientID/enroll',
    {
      schema: {
        body: enrollExistingPatientInPathwaysSchema,
        response: {
          200: enrollmentResultSchema,
          400: z.object({ message: z.string() }),
          404: z.object({ message: z.string() }),
        },
      },
      config: { permission: 'appointment:write' },
    },
    async (request) => {
      return await patientDomain.enrollExistingPatientInPathways(
        {
          patientID: request.body.patientID,
          startDate: request.body.startDate,
          pathways: request.body.pathways,
          optionalsWithinPrincipal: request.body.optionalsWithinPrincipal,
          optionalsAllowGaps: request.body.optionalsAllowGaps,
        },
        request.user.userID,
      )
    },
  )

  // Count appointments for patient in pathway (for confirmation modal)
  fastify.get<{ Params: PatientPathwayParams }>(
    '/:patientID/pathway/:pathwayID/appointments-count',
    {
      schema: {
        params: patientPathwayParamsSchema,
        response: {
          200: appointmentsCountResponseSchema,
        },
      },
      config: { permission: 'patient:read' },
    },
    (request) => {
      const { patientID, pathwayID } = request.params
      return patientDomain.countAppointmentsInPathway(patientID, pathwayID)
    },
  )

  // Remove patient from pathway
  fastify.delete<{ Params: PatientPathwayParams }>(
    '/:patientID/pathway/:pathwayID',
    {
      schema: {
        params: patientPathwayParamsSchema,
        response: {
          200: removeFromPathwayResponseSchema,
        },
      },
      config: { permission: 'appointment:write' },
    },
    (request) => {
      const { patientID, pathwayID } = request.params
      return patientDomain.removeFromPathway(
        patientID,
        pathwayID,
        request.user.userID,
      )
    },
  )

  // Get all pathways for a patient (with priority order)
  fastify.get<{ Params: GetPatientByIdParams }>(
    '/:patientID/pathways',
    {
      schema: {
        params: getPatientByIdParamsSchema,
        response: {
          200: patientPathwaysResponseSchema,
        },
      },
      config: { permission: 'patient:read' },
    },
    (request) => {
      return patientDomain.getPathways(request.params.patientID)
    },
  )

  // Reorder patient pathways by priority
  fastify.put<{
    Params: GetPatientByIdParams
    Body: ReorderPatientPathwaysBody
  }>(
    '/:patientID/pathway-priorities',
    {
      schema: {
        params: getPatientByIdParamsSchema,
        body: reorderPatientPathwaysBodySchema,
        response: {
          204: z.null(),
        },
      },
      config: { permission: 'patient:write' },
    },
    async (request, reply) => {
      await patientDomain.setPathwayPriorities(
        request.params.patientID,
        request.body.pathwayIDs,
      )
      return reply.code(204).send()
    },
  )

  return Promise.resolve()
}

export { patientRouter }
