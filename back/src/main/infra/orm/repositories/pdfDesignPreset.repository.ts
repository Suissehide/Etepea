import type { Prisma } from '../../../../generated/client'
import type { IocContainer } from '../../../types/application/ioc'
import type {
  PdfDesignPresetCreateEntityRepo,
  PdfDesignPresetEntityRepo,
  PdfDesignPresetRepositoryInterface,
  PdfDesignPresetUpdateEntityRepo,
} from '../../../types/infra/orm/repositories/pdfDesignPreset.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import type { PostgresPrismaClient } from '../postgres-client'

// Dépôt à part : `pdfDesign.repository.ts` lit les mêmes lignes sous tenant. Ici, tout passe par
// `runAsSuperAdmin`, sans quoi le garde-fou refuse ce modèle hors contexte (`await` dans le rappel).
// Seules les colonnes présentes dans le PATCH : un `undefined` remettrait la valeur par défaut.
const donneesDeMiseAJour = (params: PdfDesignPresetUpdateEntityRepo) => ({
  ...(params.name === undefined ? {} : { name: params.name }),
  ...(params.content === undefined
    ? {}
    : { content: params.content as Prisma.InputJsonValue }),
  ...(params.sortOrder === undefined ? {} : { sortOrder: params.sortOrder }),
  ...(params.archived === undefined
    ? {}
    : params.archived
      ? { archivedAt: new Date() }
      : { archivedAt: null }),
  // La date dit quand le modele a ete termine ; la remettre a null le retire de ce que les
  // services peuvent dupliquer, sans toucher aux copies deja faites.
  ...(params.published === undefined
    ? {}
    : params.published
      ? { publishedAt: new Date() }
      : { publishedAt: null }),
})

class PdfDesignPresetRepository implements PdfDesignPresetRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly errorHandler: ErrorHandlerInterface
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, errorHandler, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.errorHandler = errorHandler
    this.tenantContext = tenantContext
  }

  findAll(archived = false): Promise<PdfDesignPresetEntityRepo[]> {
    return this.tenantContext.runAsSuperAdmin(
      async () =>
        await this.prisma.pdfDesignPreset.findMany({
          where: { archivedAt: archived ? { not: null } : null },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        }),
    )
  }

  findByID(presetID: string): Promise<PdfDesignPresetEntityRepo | null> {
    return this.tenantContext.runAsSuperAdmin(
      async () =>
        await this.prisma.pdfDesignPreset.findUnique({
          where: { id: presetID },
        }),
    )
  }

  create(
    params: PdfDesignPresetCreateEntityRepo,
  ): Promise<PdfDesignPresetEntityRepo> {
    return this.tenantContext.runAsSuperAdmin(async () => {
      try {
        return await this.prisma.pdfDesignPreset.create({
          data: {
            name: params.name,
            content: params.content as Prisma.InputJsonValue,
            sortOrder: params.sortOrder,
          },
        })
      } catch (err) {
        throw this.errorHandler.boomErrorFromPrismaError({
          entityName: 'PdfDesignPreset',
          error: err,
        })
      }
    })
  }

  update(
    presetID: string,
    params: PdfDesignPresetUpdateEntityRepo,
  ): Promise<PdfDesignPresetEntityRepo> {
    return this.tenantContext.runAsSuperAdmin(async () => {
      try {
        return await this.prisma.pdfDesignPreset.update({
          where: { id: presetID },
          data: donneesDeMiseAJour(params),
        })
      } catch (err) {
        throw this.errorHandler.boomErrorFromPrismaError({
          entityName: 'PdfDesignPreset',
          error: err,
        })
      }
    })
  }

  // Une transaction d'`update` indexes, et non un `updateMany` : la table de capacites
  // declare `update`, pas `updateMany` — et ici chaque ligne recoit un rang DIFFERENT, ce
  // qu'un `updateMany` ne saurait pas faire de toute facon.
  reorder(ids: string[]): Promise<void> {
    return this.tenantContext.runAsSuperAdmin(async () => {
      await this.prisma.$transaction(
        ids.map((id, index) =>
          this.prisma.pdfDesignPreset.update({
            where: { id },
            data: { sortOrder: index },
          }),
        ),
      )
    })
  }
}

export { PdfDesignPresetRepository }
