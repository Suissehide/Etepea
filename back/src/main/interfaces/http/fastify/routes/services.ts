import type { FastifyPluginAsync } from 'fastify'

import {
  type CreateServiceBody,
  createServiceSchema,
  type ServiceParams,
  serviceDeactivationImpactResponseSchema,
  serviceParamsSchema,
  serviceResponseSchema,
  servicesResponseSchema,
  type UpdateServiceBody,
  updateServiceSchema,
} from '../schemas/service.schema'

// Gestion des services, sous le préfixe d'établissement :
// /e/:establishmentId/admin/services.
const servicesRouter: FastifyPluginAsync = (fastify) => {
  const { serviceDomain } = fastify.iocContainer

  fastify.get(
    '/',
    {
      schema: { response: { 200: servicesResponseSchema } },
      config: { permission: 'services:manage' },
    },
    () => serviceDomain.findAll(),
  )

  // Créer un service y rattache son créateur, comme COORDINATEUR —
  // voir ServiceDomain.create pour le motif.
  fastify.post<{ Body: CreateServiceBody }>(
    '/',
    {
      schema: {
        body: createServiceSchema,
        response: { 201: serviceResponseSchema },
      },
      config: { permission: 'services:manage' },
    },
    async (request, reply) => {
      const service = await serviceDomain.create(request.body)
      reply.code(201)
      return service
    },
  )

  // Renomme, désactive, réactive — une seule route pour les trois. Désactiver
  // n'exige aucun transfert : c'est réversible, réactiver rend tout.
  fastify.patch<{ Params: ServiceParams; Body: UpdateServiceBody }>(
    '/:id',
    {
      schema: {
        params: serviceParamsSchema,
        body: updateServiceSchema,
        response: { 200: serviceResponseSchema },
      },
      config: { permission: 'services:manage' },
    },
    (request) => serviceDomain.update(request.params.id, request.body),
  )

  // Les compteurs affichés avant de désactiver — absente du tableau
  // initial de la spécification, qui avait tort : l'écran ne peut
  // pas avertir sans compter.
  fastify.get<{ Params: ServiceParams }>(
    '/:id/impact-desactivation',
    {
      schema: {
        params: serviceParamsSchema,
        response: { 200: serviceDeactivationImpactResponseSchema },
      },
      config: { permission: 'services:manage' },
    },
    (request) => serviceDomain.impactDesactivation(request.params.id),
  )

  return Promise.resolve()
}

export { servicesRouter }
