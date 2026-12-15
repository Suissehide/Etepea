import Boom from '@hapi/boom'

import type {
  DiagnosticEducatifTemplate,
  Prisma,
} from '../../../../generated/client'
import type { IocContainer } from '../../../types/application/ioc'
import type {
  DiagnosticEducatifTemplateCreateEntity,
  DiagnosticEducatifTemplateEntity,
  DiagnosticEducatifTemplateUpdateEntity,
} from '../../../types/domain/diagnosticEducatifTemplate.domain.interface'
import type { DiagnosticEducatifTemplateRepositoryInterface } from '../../../types/infra/orm/repositories/diagnosticEducatifTemplate.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import type { DiagnosticSection } from '../../../utils/diagnostic-modele'
import { phraseDesReferences } from '../../../utils/references-referentiel'
import type { PostgresPrismaClient } from '../postgres-client'

const toEntity = (
  row: DiagnosticEducatifTemplate & {
    preset?: { updatedAt: Date } | null
  },
): DiagnosticEducatifTemplateEntity => ({
  ...row,
  sections: row.sections as DiagnosticSection[],
})

const asJson = (sections: DiagnosticSection[] | undefined) =>
  sections as Prisma.InputJsonValue | undefined

class DiagnosticEducatifTemplateRepository
  implements DiagnosticEducatifTemplateRepositoryInterface
{
  private readonly prisma: PostgresPrismaClient
  private readonly errorHandler: ErrorHandlerInterface
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, errorHandler, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.errorHandler = errorHandler
    this.tenantContext = tenantContext
  }

  private get scope() {
    return this.tenantContext.scope()
  }

  async findAll(archived = false): Promise<DiagnosticEducatifTemplateEntity[]> {
    const rows = await this.prisma.diagnosticEducatifTemplate.findMany({
      where: { ...this.scope, archivedAt: archived ? { not: null } : null },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    })
    // Pas de relation vers la bibliotheque (modele global) : la date se lit a part.
    const presetIds = [
      ...new Set(rows.flatMap((r) => (r.presetId ? [r.presetId] : []))),
    ]
    const presets = presetIds.length
      ? await this.prisma.diagnosticEducatifPreset.findMany({
          where: { id: { in: presetIds } },
          select: { id: true, updatedAt: true },
        })
      : []
    return rows.map((r) => ({
      ...toEntity(r),
      presetUpdatedAt:
        presets.find((p) => p.id === r.presetId)?.updatedAt ?? null,
    }))
  }

  async findAnswers(id: string): Promise<unknown[]> {
    const rows = await this.prisma.diagnosticEducatif.findMany({
      where: { templateId: id, ...this.scope },
      select: { answers: true },
    })
    return rows.map((r) => r.answers)
  }

  // Ne filtre pas les archivees, volontairement : les domaines s'en servent pour
  // valider la cible d'une reference. Filtrer ici casserait le simple
  // reenregistrement d'une ligne qui en porte deja une archivee.
  async findByID(id: string): Promise<DiagnosticEducatifTemplateEntity> {
    try {
      return toEntity(
        await this.prisma.diagnosticEducatifTemplate.findUniqueOrThrow({
          where: { id_serviceId: { id, serviceId: this.scope.serviceId } },
        }),
      )
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'DiagnosticEducatifTemplate',
        error: err,
      })
    }
  }

  async create(
    params: DiagnosticEducatifTemplateCreateEntity,
  ): Promise<DiagnosticEducatifTemplateEntity> {
    try {
      if (params.isDefault) {
        await this.prisma.diagnosticEducatifTemplate.updateMany({
          where: { ...this.scope, isDefault: true },
          data: { isDefault: false },
        })
      }
      return toEntity(
        await this.prisma.diagnosticEducatifTemplate.create({
          data: {
            ...params,
            sections: asJson(params.sections),
            ...this.scope,
          },
        }),
      )
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'DiagnosticEducatifTemplate',
        error: err,
      })
    }
  }

  async update(
    id: string,
    { archived, ...params }: DiagnosticEducatifTemplateUpdateEntity,
  ): Promise<DiagnosticEducatifTemplateEntity> {
    try {
      // Un seul modele par defaut par service.
      if (params.isDefault) {
        await this.prisma.diagnosticEducatifTemplate.updateMany({
          where: { ...this.scope, isDefault: true, id: { not: id } },
          data: { isDefault: false },
        })
      }
      return toEntity(
        await this.prisma.diagnosticEducatifTemplate.update({
          where: { id_serviceId: { id, serviceId: this.scope.serviceId } },
          data: {
            ...params,
            sections: asJson(params.sections),
            ...(archived !== undefined && {
              archivedAt: archived ? new Date() : null,
              ...(archived && { isDefault: false }),
            }),
          },
        }),
      )
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'DiagnosticEducatifTemplate',
        error: err,
      })
    }
  }
  // Suppression DEFINITIVE, reservee aux lignes deja archivees. Le refus de
  // fond vient de la base (`onDelete: Restrict`) ; ce comptage ne sert qu'a
  // dire en francais ce qui bloque, avant d'aller buter dessus.
  async deleteForever(id: string): Promise<void> {
    const comptes = await Promise.all([
      this.prisma.diagnosticEducatif.count({
        where: { templateId: id, ...this.scope },
      }),
    ])
    const bloquant = phraseDesReferences([
      {
        count: comptes[0] as number,
        singulier: 'diagnostic',
        pluriel: 'diagnostics',
      },
    ])
    if (bloquant) {
      throw Boom.conflict(
        `Suppression impossible : encore utilisé par ${bloquant}.`,
      )
    }
    // `deleteMany` et non `delete` : c'est le seul moyen d'exiger
    // `archivedAt` non nul dans le meme ordre, sans lecture prealable.
    const { count } = await this.prisma.diagnosticEducatifTemplate.deleteMany({
      where: { id: id, ...this.scope, archivedAt: { not: null } },
    })
    if (count === 0) {
      throw Boom.notFound(
        `DiagnosticEducatifTemplate introuvable ou non archivé`,
      )
    }
  }
}

export { DiagnosticEducatifTemplateRepository }
