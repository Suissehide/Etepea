import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod/v4'

import type { MembershipRowDomain } from '../../../../types/domain/membership.domain.interface'
import {
  type CreateMemberAccountBody,
  createMemberAccountResponseSchema,
  createMemberAccountSchema,
  type MemberParams,
  memberAccessLinkResponseSchema,
  memberParamsSchema,
  memberResponseSchema,
  membersResponseSchema,
  neverLoggedIn,
  projectCreatedMember,
  projectMember,
  type UpdateMemberBody,
  updateMemberSchema,
} from '../schemas/members.schema'

// `membershipId` n'est chargé que par un dépôt filtré sur l'établissement courant : jamais un autre tenant.
const membersRouter: FastifyPluginAsync = (fastify) => {
  const { membershipDomain, accessLinkDomain } = fastify.iocContainer
  const project = async (rows: MembershipRowDomain[]) => {
    const links = await accessLinkDomain.invitationLinks(
      neverLoggedIn(rows.map((row) => row.user)),
    )
    return rows.map((row) => projectMember(row, links))
  }

  fastify.get(
    '/',
    {
      schema: { response: { 200: membersResponseSchema } },
      config: { permission: 'members:manage' },
    },
    async () => await project(await membershipDomain.findAll()),
  )

  // Sous `/admin` : une route `:establishmentId` hors de ces greffons fait échouer le démarrage.
  // Projection explicite pour ne pas faire de `member.user` un oracle d'existence de comptes. Zod élaguerait
  // de toute façon : retirer l'appel ne fait rougir aucun test (voir `projectCreatedMember`).
  fastify.post<{ Body: CreateMemberAccountBody }>(
    '/account',
    {
      schema: {
        body: createMemberAccountSchema,
        response: { 201: createMemberAccountResponseSchema },
      },
      config: { permission: 'members:manage' },
    },
    async (request, reply) => {
      const { member, accessLink } = await membershipDomain.createAccount(
        request.body,
      )
      reply.code(201)
      return { member: projectCreatedMember(member), accessLink }
    },
  )

  fastify.patch<{ Params: MemberParams; Body: UpdateMemberBody }>(
    '/:membershipId',
    {
      schema: {
        params: memberParamsSchema,
        body: updateMemberSchema,
        response: { 200: memberResponseSchema },
      },
      config: { permission: 'members:manage' },
    },
    async (request) =>
      (
        await project([
          await membershipDomain.update(
            request.params.membershipId,
            request.body,
          ),
        ])
      )[0],
  )

  fastify.delete<{ Params: MemberParams }>(
    '/:membershipId',
    {
      schema: {
        params: memberParamsSchema,
        response: { 204: z.null() },
      },
      config: { permission: 'members:manage' },
    },
    async (request, reply) => {
      await membershipDomain.remove(request.params.membershipId)
      reply.code(204).send()
    },
  )

  // Le client désigne une appartenance, jamais un compte : voir `MembershipDomain.reissueAccessLink`.
  fastify.post<{ Params: MemberParams }>(
    '/:membershipId/access-link',
    {
      schema: {
        params: memberParamsSchema,
        response: { 201: memberAccessLinkResponseSchema },
      },
      config: { permission: 'members:manage' },
    },
    async (request, reply) => {
      const accessLink = await membershipDomain.reissueAccessLink(
        request.params.membershipId,
      )
      reply.code(201)
      return { accessLink }
    },
  )

  fastify.post<{ Params: MemberParams }>(
    '/:membershipId/deactivate',
    {
      schema: {
        params: memberParamsSchema,
        response: { 200: memberResponseSchema },
      },
      config: { permission: 'members:manage' },
    },
    async (request) =>
      (
        await project([
          await membershipDomain.setDeactivated(
            request.params.membershipId,
            true,
          ),
        ])
      )[0],
  )

  fastify.post<{ Params: MemberParams }>(
    '/:membershipId/reactivate',
    {
      schema: {
        params: memberParamsSchema,
        response: { 200: memberResponseSchema },
      },
      config: { permission: 'members:manage' },
    },
    async (request) =>
      (
        await project([
          await membershipDomain.setDeactivated(
            request.params.membershipId,
            false,
          ),
        ])
      )[0],
  )

  return Promise.resolve()
}

export { membersRouter }
