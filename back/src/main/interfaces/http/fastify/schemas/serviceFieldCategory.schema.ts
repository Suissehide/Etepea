import { z } from 'zod/v4'

import {
  BUILT_IN_CATEGORIES,
  BUILT_IN_FIELD_KEYS,
  CATEGORY_DATE_FIELDS,
} from '../../../../utils/service-field-types'
import { cuid } from './id.schema'

export const serviceFieldCategoryResponseSchema = z.object({
  id: cuid(),
  label: z.string(),
  order: z.number(),
  dateField: z.enum(CATEGORY_DATE_FIELDS).nullable(),
  builtIn: z.enum(BUILT_IN_CATEGORIES).nullable(),
  builtInOrder: z.record(z.string(), z.number()).nullable(),
  builtInFullWidth: z.record(z.string(), z.boolean()).nullable(),
  archived: z.boolean(),
})

export const serviceFieldCategoriesResponseSchema = z.array(
  serviceFieldCategoryResponseSchema,
)

export const getServiceFieldCategoryByIdParamsSchema = z.object({
  categoryID: cuid(),
})

export const createServiceFieldCategorySchema = z.object({
  label: z.string().trim().min(1).max(120),
})

export const updateServiceFieldCategorySchema = z
  .object({
    label: z.string().trim().min(1).max(120).optional(),
    archived: z.boolean().optional(),
  })
  .strict()

export const updateServiceFieldCategoryByIdSchema = {
  params: getServiceFieldCategoryByIdParamsSchema,
  body: updateServiceFieldCategorySchema,
}

export const reorderServiceFieldCategoriesSchema = z.object({
  ids: z.array(cuid()),
})

export const moveBuiltInFieldSchema = {
  params: z.object({ key: z.enum(BUILT_IN_FIELD_KEYS) }),
  body: z.object({ categoryId: cuid().nullable() }).strict(),
}

export const setBuiltInFieldWidthSchema = {
  params: moveBuiltInFieldSchema.params,
  body: z.object({ fullWidth: z.boolean().nullable() }).strict(),
}

export type SetBuiltInFieldWidthBody = z.infer<
  typeof setBuiltInFieldWidthSchema.body
>

export type MoveBuiltInFieldParams = z.infer<
  typeof moveBuiltInFieldSchema.params
>
export type MoveBuiltInFieldBody = z.infer<typeof moveBuiltInFieldSchema.body>

export type CreateServiceFieldCategoryBody = z.infer<
  typeof createServiceFieldCategorySchema
>
export type UpdateServiceFieldCategoryParams = z.infer<
  typeof updateServiceFieldCategoryByIdSchema.params
>
export type UpdateServiceFieldCategoryBody = z.infer<
  typeof updateServiceFieldCategoryByIdSchema.body
>
export type ReorderServiceFieldCategoriesBody = z.infer<
  typeof reorderServiceFieldCategoriesSchema
>
