import type { DiagnosticEducatifTemplate } from '../../../generated/client'
import type { DiagnosticSection } from '../../utils/diagnostic-modele'

export type DiagnosticEducatifTemplateEntity = Omit<
  DiagnosticEducatifTemplate,
  'sections'
> & {
  sections: DiagnosticSection[]
  // Date de la derniere mise a jour du modele de bibliotheque copie, si elle suit la copie.
  presetUpdatedAt?: Date | null
}

export type DiagnosticEducatifTemplateCreateEntity = {
  name: string
  description?: string | null
  sections?: DiagnosticSection[]
  isDefault?: boolean
  presetId?: string | null
  presetCopiedAt?: Date | null
}

export type DiagnosticEducatifTemplateUpdateEntity = Partial<
  Omit<DiagnosticEducatifTemplateCreateEntity, 'presetId' | 'presetCopiedAt'>
> & {
  // `true` archive, `false` restaure.
  archived?: boolean
}

export interface DiagnosticEducatifTemplateDomainInterface {
  findAll: (archived?: boolean) => Promise<DiagnosticEducatifTemplateEntity[]>
  findByID: (id: string) => Promise<DiagnosticEducatifTemplateEntity>
  create: (
    params: DiagnosticEducatifTemplateCreateEntity,
  ) => Promise<DiagnosticEducatifTemplateEntity>
  // Copie un modele publie de la bibliotheque dans le service.
  createFromPreset: (
    presetId: string,
  ) => Promise<DiagnosticEducatifTemplateEntity>
  update: (
    id: string,
    params: DiagnosticEducatifTemplateUpdateEntity,
  ) => Promise<DiagnosticEducatifTemplateEntity>
  // Nombre de diagnostics ayant repondu, par question.
  answerCounts: (id: string) => Promise<Record<string, number>>
  // Suppression definitive : refusee si la ligne n'est pas archivee,
  // ou si quoi que ce soit la reference encore.
  deleteForever: (id: string) => Promise<void>
}
