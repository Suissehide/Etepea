import { z } from 'zod/v4'

import { cuid } from './id.schema'

const locationKind = z.string().trim().min(1).max(60)

const locationEntity = {
  name: z.string().min(1),
  kind: locationKind.nullable().optional(),
  capacity: z.int().min(1).nullable().optional(),
}

export const locationResponseSchema = z.object({
  id: cuid(),
  name: z.string(),
  kind: locationKind.nullish(),
  capacity: z.int().nullish(),
})

export const locationsResponseSchema = z.array(locationResponseSchema)

export const listLocationsQuerySchema = z.object({
  archived: z.stringbool().default(false),
})

export const getLocationByIdParamsSchema = z.object({
  locationID: cuid(),
})

export const createLocationSchema = z.object({
  ...locationEntity,
})

export const updateLocationSchema = z.object({
  ...locationEntity,
  name: z.string().min(1).optional(),
  archived: z.boolean().optional(),
})

export const deleteLocationByIdParamsSchema = getLocationByIdParamsSchema

export const updateLocationByIdSchema = {
  params: getLocationByIdParamsSchema,
  body: updateLocationSchema,
}

export const locationKindsSchema = z.array(locationKind)

// Tons d'étiquette du front (components/table/etiquette.tsx).
export const tonTypeSalle = z.enum([
  'primaire',
  'succes',
  'neutre',
  'danger',
  'rose',
  'alerte',
  'temporaire',
])
export const locationKindTonsSchema = z.record(z.string(), tonTypeSalle)

// `from` : le nom d'avant, pour renommer le type sur les salles qui le portent.
export const putLocationKindsSchema = z.object({
  kinds: z
    .array(
      z.object({
        name: locationKind,
        from: z.string().optional(),
        ton: tonTypeSalle.optional(),
      }),
    )
    .refine((k) => new Set(k.map((x) => x.name)).size === k.length, {
      message: 'Deux types portent le même nom',
    }),
})

export type PutLocationKindsBody = z.infer<typeof putLocationKindsSchema>
export type ListLocationsQuery = z.infer<typeof listLocationsQuerySchema>
export type GetLocationByIdParams = z.infer<typeof getLocationByIdParamsSchema>
export type CreateLocationBody = z.infer<typeof createLocationSchema>
export type UpdateLocationParams = z.infer<
  typeof updateLocationByIdSchema.params
>
export type UpdateLocationBody = z.infer<typeof updateLocationByIdSchema.body>
export type DeleteLocationByIdParams = z.infer<
  typeof deleteLocationByIdParamsSchema
>
export type LocationResponse = z.infer<typeof locationResponseSchema>
