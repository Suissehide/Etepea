import Boom from '@hapi/boom'

import type { IocContainer } from '../types/application/ioc'
import type {
  DiagnosticEducatifTemplateCreateEntity,
  DiagnosticEducatifTemplateDomainInterface,
  DiagnosticEducatifTemplateEntity,
  DiagnosticEducatifTemplateUpdateEntity,
} from '../types/domain/diagnosticEducatifTemplate.domain.interface'
import type { DiagnosticEducatifPresetRepositoryInterface } from '../types/infra/orm/repositories/diagnosticEducatifPreset.repository.interface'
import type { DiagnosticEducatifTemplateRepositoryInterface } from '../types/infra/orm/repositories/diagnosticEducatifTemplate.repository.interface'
import { type DiagnosticSection, isAnswered } from '../utils/diagnostic-modele'

export const countAnswers = (answers: unknown[]): Record<string, number> => {
  const counts: Record<string, number> = {}
  for (const a of answers) {
    for (const [id, value] of Object.entries((a ?? {}) as object)) {
      if (isAnswered(value)) {
        counts[id] = (counts[id] ?? 0) + 1
      }
    }
  }
  return counts
}

// Le type d'une question deja repondue est fixe, et elle ne peut que s'archiver, pas disparaitre.
export const assertSectionsCompatibles = (
  before: DiagnosticSection[],
  after: DiagnosticSection[],
  counts: Record<string, number>,
): void => {
  const next = new Map(after.flatMap((s) => s.questions).map((q) => [q.id, q]))
  for (const q of before.flatMap((s) => s.questions)) {
    const n = counts[q.id] ?? 0
    if (n === 0) {
      continue
    }
    const nq = next.get(q.id)
    if (!nq) {
      throw Boom.conflict(
        `« ${q.label} » a des réponses : retirez-la au lieu de la supprimer.`,
      )
    }
    if (nq.type !== q.type) {
      throw Boom.conflict(
        `Le type de « ${q.label} » est fixé : ${n} diagnostic${n > 1 ? 's y ont' : ' y a'} répondu.`,
      )
    }
  }
}

class DiagnosticEducatifTemplateDomain
  implements DiagnosticEducatifTemplateDomainInterface
{
  private readonly diagnosticEducatifTemplateRepository: DiagnosticEducatifTemplateRepositoryInterface
  private readonly diagnosticEducatifPresetRepository: DiagnosticEducatifPresetRepositoryInterface

  constructor({
    diagnosticEducatifTemplateRepository,
    diagnosticEducatifPresetRepository,
  }: IocContainer) {
    this.diagnosticEducatifTemplateRepository =
      diagnosticEducatifTemplateRepository
    this.diagnosticEducatifPresetRepository = diagnosticEducatifPresetRepository
  }

  findAll(archived?: boolean): Promise<DiagnosticEducatifTemplateEntity[]> {
    return this.diagnosticEducatifTemplateRepository.findAll(archived)
  }

  findByID(id: string): Promise<DiagnosticEducatifTemplateEntity> {
    return this.diagnosticEducatifTemplateRepository.findByID(id)
  }

  create(
    params: DiagnosticEducatifTemplateCreateEntity,
  ): Promise<DiagnosticEducatifTemplateEntity> {
    return this.diagnosticEducatifTemplateRepository.create(params)
  }

  async createFromPreset(
    presetId: string,
  ): Promise<DiagnosticEducatifTemplateEntity> {
    const preset =
      await this.diagnosticEducatifPresetRepository.findPublishedByID(presetId)
    if (!preset) {
      throw Boom.notFound('Modèle de bibliothèque introuvable')
    }
    const existing = await this.diagnosticEducatifTemplateRepository.findAll()
    return this.diagnosticEducatifTemplateRepository.create({
      name: preset.name,
      description: preset.description,
      sections: preset.sections,
      isDefault: existing.length === 0,
      presetId: preset.id,
      presetCopiedAt: new Date(),
    })
  }

  async update(
    id: string,
    params: DiagnosticEducatifTemplateUpdateEntity,
  ): Promise<DiagnosticEducatifTemplateEntity> {
    if (params.sections) {
      const current =
        await this.diagnosticEducatifTemplateRepository.findByID(id)
      assertSectionsCompatibles(
        current.sections,
        params.sections,
        await this.answerCounts(id),
      )
    }
    return this.diagnosticEducatifTemplateRepository.update(id, params)
  }

  async answerCounts(id: string): Promise<Record<string, number>> {
    return countAnswers(
      await this.diagnosticEducatifTemplateRepository.findAnswers(id),
    )
  }

  deleteForever(id: string): Promise<void> {
    return this.diagnosticEducatifTemplateRepository.deleteForever(id)
  }
}

export { DiagnosticEducatifTemplateDomain }
