import type {
  DiagnosticEducatifPreset,
  Prisma,
} from '../../../../generated/client'
import type { IocContainer } from '../../../types/application/ioc'
import type {
  DiagnosticEducatifPresetEntity,
  DiagnosticEducatifPresetUpdateEntity,
} from '../../../types/domain/diagnosticEducatifPreset.domain.interface'
import type { DiagnosticEducatifPresetRepositoryInterface } from '../../../types/infra/orm/repositories/diagnosticEducatifPreset.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import type { DiagnosticSection } from '../../../utils/diagnostic-modele'
import type { PostgresPrismaClient } from '../postgres-client'

const toEntity = (
  row: DiagnosticEducatifPreset,
): DiagnosticEducatifPresetEntity => ({
  ...row,
  sections: row.sections as DiagnosticSection[],
})

const dateOuNull = (flag: boolean | undefined) =>
  flag === undefined ? undefined : flag ? new Date() : null

// Les ecritures et la liste complete passent par `runAsSuperAdmin` (meme regle que PdfDesignPreset) ;
// les lectures des modeles publies se font sous le contexte du service qui les copie.
class DiagnosticEducatifPresetRepository
  implements DiagnosticEducatifPresetRepositoryInterface
{
  private readonly prisma: PostgresPrismaClient
  private readonly errorHandler: ErrorHandlerInterface
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, errorHandler, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.errorHandler = errorHandler
    this.tenantContext = tenantContext
  }

  findAll(archived: boolean): Promise<DiagnosticEducatifPresetEntity[]> {
    return this.tenantContext.runAsSuperAdmin(async () =>
      (
        await this.prisma.diagnosticEducatifPreset.findMany({
          where: { archivedAt: archived ? { not: null } : null },
          orderBy: { name: 'asc' },
        })
      ).map(toEntity),
    )
  }

  findByID(id: string): Promise<DiagnosticEducatifPresetEntity | null> {
    return this.tenantContext.runAsSuperAdmin(async () => {
      const row = await this.prisma.diagnosticEducatifPreset.findUnique({
        where: { id },
      })
      return row ? toEntity(row) : null
    })
  }

  create(params: {
    name: string
    description?: string | null
    sections: DiagnosticSection[]
  }): Promise<DiagnosticEducatifPresetEntity> {
    return this.tenantContext.runAsSuperAdmin(async () =>
      toEntity(
        await this.prisma.diagnosticEducatifPreset.create({
          data: {
            name: params.name,
            description: params.description ?? null,
            sections: params.sections as Prisma.InputJsonValue,
          },
        }),
      ),
    )
  }

  update(
    id: string,
    params: DiagnosticEducatifPresetUpdateEntity,
  ): Promise<DiagnosticEducatifPresetEntity> {
    return this.tenantContext.runAsSuperAdmin(async () => {
      try {
        return toEntity(
          await this.prisma.diagnosticEducatifPreset.update({
            where: { id },
            data: {
              name: params.name,
              description: params.description,
              sections: params.sections as Prisma.InputJsonValue | undefined,
              publishedAt: dateOuNull(params.published),
              archivedAt: dateOuNull(params.archived),
            },
          }),
        )
      } catch (err) {
        throw this.errorHandler.boomErrorFromPrismaError({
          entityName: 'DiagnosticEducatifPreset',
          error: err,
        })
      }
    })
  }

  async findPublished(): Promise<DiagnosticEducatifPresetEntity[]> {
    return (
      await this.prisma.diagnosticEducatifPreset.findMany({
        where: { archivedAt: null, publishedAt: { not: null } },
        orderBy: { name: 'asc' },
      })
    ).map(toEntity)
  }

  async findPublishedByID(
    id: string,
  ): Promise<DiagnosticEducatifPresetEntity | null> {
    const row = await this.prisma.diagnosticEducatifPreset.findFirst({
      where: { id, archivedAt: null, publishedAt: { not: null } },
    })
    return row ? toEntity(row) : null
  }
}

export { DiagnosticEducatifPresetRepository }
