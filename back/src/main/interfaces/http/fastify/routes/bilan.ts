import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod/v4'

import { hasPermission } from '../../../../utils/permissions'
import { requireTenant } from '../plugins/tenant.plugin'
import { diagnosticEducatifsResponseSchema } from '../schemas/diagnosticEducatif.schema'
import { cuid } from '../schemas/id.schema'

const paramsSchema = z.object({ patientID: cuid() })

// Données du bilan éducatif (MDS-25), mis en page côté front ; la lecture vaut export, journalisé.
const bilanRouter: FastifyPluginAsync = (fastify) => {
  const { diagnosticEducatifDomain, patientServiceFileDomain } =
    fastify.iocContainer

  fastify.get<{ Params: z.infer<typeof paramsSchema> }>(
    '/',
    {
      schema: {
        params: paramsSchema,
        response: {
          200: z.object({
            diagnostics: diagnosticEducatifsResponseSchema,
            // Retiré par le crochet clinique sans `clinical:read`.
            education: z.record(z.string(), z.unknown()).optional(),
          }),
        },
      },
      config: { permission: 'pdf:export' },
    },
    async (request) => {
      const { patientID } = request.params
      const { servicePermissions, establishmentRole } = requireTenant(request)
      const clinique = hasPermission(
        { servicePermissions, establishmentRole },
        'clinical:read',
      )
      const [diagnostics, serviceFile] = await Promise.all([
        clinique ? diagnosticEducatifDomain.findByPatientID(patientID) : [],
        patientServiceFileDomain.findByPatient(patientID),
      ])
      return {
        diagnostics,
        education: (serviceFile?.education ?? {}) as Record<string, unknown>,
      }
    },
  )

  return Promise.resolve()
}

export { bilanRouter }
