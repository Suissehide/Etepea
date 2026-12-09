import type { FastifyPluginAsync } from 'fastify'

import {
  SANS_ETABLISSEMENT,
  type SuperAdminAccessLogPage,
  type SuperAdminAccessLogQuery,
  superAdminAccessLogQuerySchema,
  superAdminAccessLogsResponseSchema,
} from '../../schemas/superAdminAccessLog.schema'

// Seule route qui lit les lignes sans établissement (amorçage super-admin) et les consultations
// à l'échelle de la plateforme. Les gardes sont héritées de super-admin.routes.ts.
const accessLogRouter: FastifyPluginAsync = (fastify) => {
  const { activityLogDomain, patientAccessLogDomain } = fastify.iocContainer

  fastify.get<{ Querystring: SuperAdminAccessLogQuery }>(
    '/',
    {
      schema: {
        querystring: superAdminAccessLogQuerySchema,
        response: { 200: superAdminAccessLogsResponseSchema },
      },
      config: { permission: 'establishments:manage' },
    },
    async (request): Promise<SuperAdminAccessLogPage> => {
      const { source, establishmentId, compte, action, page, pageSize } =
        request.query
      // La valeur réservée est traduite ici, une fois : les dépôts ne voient qu'un booléen et de vrais identifiants.
      const sansEtablissement = establishmentId === SANS_ETABLISSEMENT
      const filters = {
        establishmentId: sansEtablissement ? undefined : establishmentId,
        sansEtablissement,
        compte,
        action,
        page,
        pageSize,
      }

      // `page`/`pageSize` viennent de la requête validée, `total` du dépôt (même `where`, hors page).
      if (source === 'activite') {
        const { data, total } =
          await activityLogDomain.findAllPlatformWide(filters)
        const entries = data.map((row) => ({
          id: row.id,
          source: 'activite' as const,
          establishmentId: row.establishmentId,
          serviceId: row.serviceId,
          userID: row.userID,
          userFirstName: row.userFirstName,
          userLastName: row.userLastName,
          action: row.action,
          createdAt: row.createdAt,
          entityType: row.entityType,
          entityID: row.entityID,
          patientId: null,
          // `ActivityLog` n'a pas cette notion : `null`, jamais `false` -- voir le commentaire du
          // schema de reponse.
          accesParOctroi: null,
        }))
        return { data: entries, total, page, pageSize }
      }

      // Construction champ par champ, jamais `...row` : `exportFilters` ne doit pas atteindre ce DTO.
      const { data, total } =
        await patientAccessLogDomain.findAllPlatformWide(filters)
      const entries = data.map((row) => ({
        id: row.id,
        source: 'acces' as const,
        establishmentId: row.establishmentId,
        serviceId: row.serviceId,
        userID: row.userID,
        userFirstName: row.userFirstName,
        userLastName: row.userLastName,
        action: row.action,
        createdAt: row.createdAt,
        entityType: null,
        entityID: null,
        patientId: row.patientId ?? null,
        accesParOctroi: row.accesParOctroi,
      }))
      return { data: entries, total, page, pageSize }
    },
  )

  return Promise.resolve()
}

export { accessLogRouter }
