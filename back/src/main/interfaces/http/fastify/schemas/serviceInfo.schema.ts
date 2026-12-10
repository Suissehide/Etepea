import { z } from 'zod/v4'

export const SERVICE_INFO_MAX_CHARS = 300

// Le texte visible, sans le balisage couleur ({rouge:…}), gras (**), italique (*) ni l'adresse des liens.
export const texteVisible = (text: string) =>
  text
    .replace(/\{(?:rouge|orange|vert|bleu|violet):([^}]*)\}/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*/g, '')

export const updateServiceInfoSchema = z
  .object({
    infoEnabled: z.boolean(),
    infoTitle: z.string().trim().max(80).nullable(),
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
  infoText: z.string().nullable(),
})

export type UpdateServiceInfoBody = z.infer<typeof updateServiceInfoSchema>
