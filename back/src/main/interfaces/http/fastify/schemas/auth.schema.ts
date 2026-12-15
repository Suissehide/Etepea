import { z } from 'zod/v4'

import { meResponseSchema } from './me.schema'
import { passwordSchema } from './password.schema'

export const signInSchema = z.object({
  email: z.email({
    error: (issue) =>
      issue.input === undefined ? 'Email is required' : 'Email is not valid',
  }),
  password: z.string(),
  // « Rester connecté » : sans lui, la session s'arrête à la fermeture du navigateur.
  remember: z.boolean().optional(),
})
export const signInResponseSchema = meResponseSchema

export type SignInInput = z.infer<typeof signInSchema>

// Le jeton passe dans le CORPS d'un POST, jamais dans une URL : cette forme est ce
// qui l'exige — il n'existe aucun paramètre d'URL ni de query pour ce champ.
export const accessLinkConsumeSchema = z.object({
  token: z.string({
    error: () => 'Token is required',
  }),
  password: passwordSchema,
})
export const accessLinkConsumeResponseSchema = z.object({
  success: z.boolean(),
  email: z.string(),
})

export type AccessLinkConsumeInput = z.infer<typeof accessLinkConsumeSchema>

export const passwordForgotSchema = signInSchema.pick({ email: true })
export type PasswordForgotInput = z.infer<typeof passwordForgotSchema>
