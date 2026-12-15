import type { DiagnosticSection } from '../../../../utils/diagnostic-modele'
import type {
  DiagnosticEducatifPresetEntity,
  DiagnosticEducatifPresetUpdateEntity,
} from '../../../domain/diagnosticEducatifPreset.domain.interface'

export interface DiagnosticEducatifPresetRepositoryInterface {
  findAll: (archived: boolean) => Promise<DiagnosticEducatifPresetEntity[]>
  findByID: (id: string) => Promise<DiagnosticEducatifPresetEntity | null>
  create: (params: {
    name: string
    description?: string | null
    sections: DiagnosticSection[]
  }) => Promise<DiagnosticEducatifPresetEntity>
  update: (
    id: string,
    params: DiagnosticEducatifPresetUpdateEntity,
  ) => Promise<DiagnosticEducatifPresetEntity>
  // Lectures sous contexte de service (pas de runAsSuperAdmin).
  findPublished: () => Promise<DiagnosticEducatifPresetEntity[]>
  findPublishedByID: (
    id: string,
  ) => Promise<DiagnosticEducatifPresetEntity | null>
}
