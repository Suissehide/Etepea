import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod/v4'

import { neverLoggedIn } from '../schemas/members.schema'
import {
  type InviteServiceMemberBody,
  inviteServiceMemberResponseSchema,
  inviteServiceMemberSchema,
  projectServiceMember,
  type ServiceMemberParams,
  type SetServiceRoleBody,
  type SetServiceSoignantBody,
  serviceMemberParamsSchema,
  serviceMemberResponseSchema,
  serviceMembersResponseSchema,
  setServiceRoleSchema,
  setServiceSoignantSchema,
} from '../schemas/serviceMembers.schema'

// Sous le prefixe de service : /e/:establishmentId/s/:serviceId/membres (2026-09-29).
//
// Les soignants sont propres a chaque service : le rattachement d'un membre a un soignant ne peut
// donc se regler que depuis le service, ou les deux sont lisibles (l'administration
// d'etablissement n'a pas de service en contexte, et le garde-fou de tenant lui refuse toute
// lecture d'un modele de service). La lecture suit `members:read` (tout membre du service voit
// qui y travaille). Le rattachement d'un membre a un soignant, comme l'equipe elle-meme (inviter,
// changer le role de service, retirer), suit `service-members:manage` : cette permission accorde
// des DROITS, et il faut pouvoir l'oter sans oter `soignants:write`, qui ne regle que le
// parametrage. Son perimetre s'arrete au service courant ; les comptes et les rattachements
// d'etablissement restent a `members:manage`.
const serviceMembersRouter: FastifyPluginAsync = (fastify) => {
  const { membershipDomain, accessLinkDomain } = fastify.iocContainer
  const project = async (
    rows: Parameters<typeof projectServiceMember>[0][],
  ) => {
    const links = await accessLinkDomain.invitationLinks(
      neverLoggedIn(rows.map((row) => row.establishmentMembership.user)),
    )
    return rows.map((row) => projectServiceMember(row, links))
  }

  fastify.get(
    '/',
    {
      schema: { response: { 200: serviceMembersResponseSchema } },
      config: { permission: 'members:read' },
    },
    async () => {
      const taskIds = new Set(
        (await membershipDomain.findTaskMembers()).map((row) => row.id),
      )
      const members = await project(await membershipDomain.findServiceMembers())
      return members.map((m) => ({ ...m, canTasks: taskIds.has(m.id) }))
    },
  )

  fastify.post<{ Body: InviteServiceMemberBody }>(
    '/',
    {
      schema: {
        body: inviteServiceMemberSchema,
        response: { 201: inviteServiceMemberResponseSchema },
      },
      config: { permission: 'service-members:manage' },
    },
    async (request, reply) => {
      const result = await membershipDomain.inviteToService(request.body)
      reply.code(201)
      return result
    },
  )

  fastify.patch<{ Params: ServiceMemberParams; Body: SetServiceRoleBody }>(
    '/:serviceMembershipId',
    {
      schema: {
        params: serviceMemberParamsSchema,
        body: setServiceRoleSchema,
        response: { 200: serviceMemberResponseSchema },
      },
      config: { permission: 'service-members:manage' },
    },
    async (request) =>
      (
        await project([
          await membershipDomain.setServiceMemberRole(
            request.params.serviceMembershipId,
            request.body.roleId,
          ),
        ])
      )[0],
  )

  fastify.delete<{ Params: ServiceMemberParams }>(
    '/:serviceMembershipId',
    {
      schema: {
        params: serviceMemberParamsSchema,
        response: { 204: z.null() },
      },
      config: { permission: 'service-members:manage' },
    },
    async (request, reply) => {
      await membershipDomain.removeServiceMember(
        request.params.serviceMembershipId,
      )
      reply.code(204).send()
    },
  )

  fastify.post<{ Params: ServiceMemberParams }>(
    '/:serviceMembershipId/access-email',
    {
      schema: {
        params: serviceMemberParamsSchema,
        response: { 204: z.null() },
      },
      config: { permission: 'service-members:manage' },
    },
    async (request, reply) => {
      await membershipDomain.resendServiceMemberAccess(
        request.params.serviceMembershipId,
      )
      reply.code(204).send()
    },
  )

  // Le membre connecte regle lui-meme les soignants qu'il incarne ici : `referentials:read`, comme
  // la liste des soignants dans laquelle il le choisit.
  fastify.patch<{ Body: SetServiceSoignantBody }>(
    '/me/soignant',
    {
      schema: {
        body: setServiceSoignantSchema,
        response: { 200: serviceMemberResponseSchema },
      },
      config: { permission: 'referentials:read' },
    },
    async (request) =>
      (
        await project([
          await membershipDomain.setOwnServiceSoignants(
            request.body.soignantIds,
          ),
        ])
      )[0],
  )

  fastify.patch<{ Params: ServiceMemberParams; Body: SetServiceSoignantBody }>(
    '/:serviceMembershipId/soignant',
    {
      schema: {
        params: serviceMemberParamsSchema,
        body: setServiceSoignantSchema,
        response: { 200: serviceMemberResponseSchema },
      },
      config: { permission: 'service-members:manage' },
    },
    async (request) =>
      (
        await project([
          await membershipDomain.setServiceSoignants(
            request.params.serviceMembershipId,
            request.body.soignantIds,
          ),
        ])
      )[0],
  )

  return Promise.resolve()
}

export { serviceMembersRouter }
