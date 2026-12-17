import { z } from 'zod/v4'

export const SERVICE_INFO_MAX_CHARS = 300

// Le texte visible, sans le balisage couleur ({#dc2626:…}), gras (**), italique (*) ni l'adresse des liens.
export const texteVisible = (text: string) =>
  text
    .replace(/\{#[0-9a-fA-F]{6}:([^}]*)\}/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*/g, '')

const TAILLES = ['small', 'medium', 'large'] as const
const STYLES = ['bold', 'italic', 'normal'] as const

export const updateServiceInfoSchema = z
  .object({
    infoEnabled: z.boolean(),
    infoTitle: z.string().trim().max(80).nullable(),
    infoTitleColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .nullable()
      .optional(),
    infoTitleSize: z.enum(TAILLES).optional(),
    infoTitleStyle: z.enum(STYLES).optional(),
    infoText: z
      .string()
      .max(1000)
      .refine((t) => texteVisible(t).length <= SERVICE_INFO_MAX_CHARS, {
        message: `${SERVICE_INFO_MAX_CHARS} caractères au plus`,
      })
      .nullable(),
  })
  .strict()

export const serviceInfoResponseSchema = z.object({
  infoEnabled: z.boolean(),
  infoTitle: z.string().nullable(),
  infoTitleColor: z.string().nullable(),
  infoTitleSize: z.string(),
  infoTitleStyle: z.string(),
  infoText: z.string().nullable(),
})

export type UpdateServiceInfoBody = z.infer<typeof updateServiceInfoSchema>
