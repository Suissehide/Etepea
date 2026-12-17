import type { FastifyPluginAsync } from 'fastify'

import type { ServiceEntityDomain } from '../../../../types/domain/service.domain.interface'
import {
  serviceInfoResponseSchema,
  type UpdateServiceInfoBody,
  updateServiceInfoSchema,
} from '../schemas/serviceInfo.schema'

const enReponse = (service: ServiceEntityDomain) => ({
  infoEnabled: service.infoEnabled,
  infoTitle: service.infoTitle,
  infoTitleColor: service.infoTitleColor,
  infoTitleSize: service.infoTitleSize,
  infoTitleStyle: service.infoTitleStyle,
  infoText: service.infoText,
})

// Encart « Infos du service » : lu par toute l'équipe (`referentials:read`, dans chaque rôle
// par défaut), modifié par qui gère l'équipe du service.
const serviceInfoRouter: FastifyPluginAsync = (fastify) => {
  const { serviceDomain } = fastify.iocContainer

  fastify.get(
    '/',
    {
      schema: { response: { 200: serviceInfoResponseSchema } },
      config: { permission: 'referentials:read' },
    },
    async () => enReponse(await serviceDomain.findCurrent()),
  )

  fastify.patch<{ Body: UpdateServiceInfoBody }>(
    '/',
    {
      schema: {
        body: updateServiceInfoSchema,
        response: { 200: serviceInfoResponseSchema },
      },
      config: { permission: 'service-members:manage' },
    },
    async (request) => enReponse(await serviceDomain.updateInfo(request.body)),
  )

  return Promise.resolve()
}

export { serviceInfoRouter }
