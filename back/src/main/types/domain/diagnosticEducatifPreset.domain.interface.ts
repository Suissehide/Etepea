import type { DiagnosticEducatifPreset } from '../../../generated/client'
import type { DiagnosticSection } from '../../utils/diagnostic-modele'

export type DiagnosticEducatifPresetEntity = Omit<
  DiagnosticEducatifPreset,
  'sections'
> & { sections: DiagnosticSection[] }

export type DiagnosticEducatifPresetCreateEntity = {
  name: string
  description?: string | null
  sections?: DiagnosticSection[]
  // Duplique un modele existant au lieu de partir de zero.
  sourceId?: string
}

export type DiagnosticEducatifPresetUpdateEntity = {
  name?: string
  description?: string | null
  sections?: DiagnosticSection[]
  published?: boolean
  archived?: boolean
}

export interface DiagnosticEducatifPresetDomainInterface {
  // Super-admin : tous les modeles, brouillons compris.
  findAll: (archived?: boolean) => Promise<DiagnosticEducatifPresetEntity[]>
  findByID: (id: string) => Promise<DiagnosticEducatifPresetEntity>
  create: (
    params: DiagnosticEducatifPresetCreateEntity,
  ) => Promise<DiagnosticEducatifPresetEntity>
  update: (
    id: string,
    params: DiagnosticEducatifPresetUpdateEntity,
  ) => Promise<DiagnosticEducatifPresetEntity>
  // Service : seulement les modeles publies.
  findPublished: () => Promise<DiagnosticEducatifPresetEntity[]>
  findPublishedByID: (id: string) => Promise<DiagnosticEducatifPresetEntity>
}
