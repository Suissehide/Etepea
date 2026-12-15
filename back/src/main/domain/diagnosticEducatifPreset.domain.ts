import Boom from '@hapi/boom'

import type { IocContainer } from '../types/application/ioc'
import type {
  DiagnosticEducatifPresetCreateEntity,
  DiagnosticEducatifPresetDomainInterface,
  DiagnosticEducatifPresetEntity,
  DiagnosticEducatifPresetUpdateEntity,
} from '../types/domain/diagnosticEducatifPreset.domain.interface'
import type { DiagnosticEducatifPresetRepositoryInterface } from '../types/infra/orm/repositories/diagnosticEducatifPreset.repository.interface'

class DiagnosticEducatifPresetDomain
  implements DiagnosticEducatifPresetDomainInterface
{
  private readonly diagnosticEducatifPresetRepository: DiagnosticEducatifPresetRepositoryInterface

  constructor({ diagnosticEducatifPresetRepository }: IocContainer) {
    this.diagnosticEducatifPresetRepository = diagnosticEducatifPresetRepository
  }

  findAll(archived = false): Promise<DiagnosticEducatifPresetEntity[]> {
    return this.diagnosticEducatifPresetRepository.findAll(archived)
  }

  async findByID(id: string): Promise<DiagnosticEducatifPresetEntity> {
    const preset = await this.diagnosticEducatifPresetRepository.findByID(id)
    if (!preset) {
      throw Boom.notFound('Modèle introuvable')
    }
    return preset
  }

  async create({
    sourceId,
    ...params
  }: DiagnosticEducatifPresetCreateEntity): Promise<DiagnosticEducatifPresetEntity> {
    const source = sourceId ? await this.findByID(sourceId) : null
    return this.diagnosticEducatifPresetRepository.create({
      name: params.name,
      description: params.description ?? source?.description,
      sections: params.sections ?? source?.sections ?? [],
    })
  }

  update(
    id: string,
    params: DiagnosticEducatifPresetUpdateEntity,
  ): Promise<DiagnosticEducatifPresetEntity> {
    return this.diagnosticEducatifPresetRepository.update(id, params)
  }

  findPublished(): Promise<DiagnosticEducatifPresetEntity[]> {
    return this.diagnosticEducatifPresetRepository.findPublished()
  }

  async findPublishedByID(id: string): Promise<DiagnosticEducatifPresetEntity> {
    const preset =
      await this.diagnosticEducatifPresetRepository.findPublishedByID(id)
    if (!preset) {
      throw Boom.notFound('Modèle introuvable')
    }
    return preset
  }
}

export { DiagnosticEducatifPresetDomain }
