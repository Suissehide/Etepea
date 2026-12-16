import { z } from 'zod/v4'

export const patientRemindersSchema = z.object({
  push: z.boolean(),
  email: z.boolean(),
  pushKey: z.string().nullable(),
})

export const patientRemindersInputSchema = z.object({
  push: z.boolean(),
  email: z.boolean(),
})

// Forme de PushSubscription.toJSON() côté navigateur.
export const patientPushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1000),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
})

export const patientPushEndpointSchema = z.object({
  endpoint: z.string().min(1).max(1000),
})
