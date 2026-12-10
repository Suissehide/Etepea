import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod/v4'

import {
  type CreateTaskBody,
  createTaskSchema,
  type SetTaskDoneBody,
  setTaskDoneSchema,
  type TaskParams,
  taskParamsSchema,
  taskResponseSchema,
  tasksResponseSchema,
} from '../schemas/task.schema'

const taskRouter: FastifyPluginAsync = (fastify) => {
  const { taskDomain } = fastify.iocContainer

  fastify.get(
    '/',
    {
      schema: { response: { 200: tasksResponseSchema } },
      config: { permission: 'tasks:read' },
    },
    () => taskDomain.findAll(),
  )

  fastify.post<{ Body: CreateTaskBody }>(
    '/',
    {
      schema: { body: createTaskSchema, response: { 201: taskResponseSchema } },
      config: { permission: 'tasks:write' },
    },
    async (request, reply) => {
      const task = await taskDomain.create(request.body)
      reply.code(201)
      return task
    },
  )

  fastify.put<{ Params: TaskParams; Body: CreateTaskBody }>(
    '/:taskId',
    {
      schema: {
        params: taskParamsSchema,
        body: createTaskSchema,
        response: { 200: taskResponseSchema },
      },
      config: { permission: 'tasks:write' },
    },
    (request) => taskDomain.update(request.params.taskId, request.body),
  )

  fastify.patch<{ Params: TaskParams; Body: SetTaskDoneBody }>(
    '/:taskId',
    {
      schema: {
        params: taskParamsSchema,
        body: setTaskDoneSchema,
        response: { 200: taskResponseSchema },
      },
      config: { permission: 'tasks:write' },
    },
    (request) => taskDomain.setDone(request.params.taskId, request.body.done),
  )

  fastify.delete<{ Params: TaskParams }>(
    '/:taskId',
    {
      schema: { params: taskParamsSchema, response: { 204: z.null() } },
      config: { permission: 'tasks:write' },
    },
    async (request, reply) => {
      await taskDomain.delete(request.params.taskId)
      reply.code(204).send()
    },
  )

  return Promise.resolve()
}

export { taskRouter }
