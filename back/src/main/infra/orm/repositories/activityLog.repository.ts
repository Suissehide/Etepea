import type { Prisma } from '../../../../generated/client'
import type { IocContainer } from '../../../types/application/ioc'
import type { PrimaTransactionClient } from '../../../types/infra/orm/client'
import type {
  ActivityLogCreateEntityRepo,
  ActivityLogFindManyParams,
  ActivityLogFindManyResult,
  ActivityLogRepositoryInterface,
  ActivityLogScopeFilters,
  PlanningDeletionRepo,
  PlatformAccessLogFilters,
  PlatformAccessLogPage,
} from '../../../types/infra/orm/repositories/activityLog.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import { platformCompteFilter } from '../../../utils/platform-access-log-filters'
import type { PostgresPrismaClient } from '../postgres-client'

const PAGE_SIZE = 50

class ActivityLogRepository implements ActivityLogRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly tenantContext: TenantContextInterface
  private readonly errorHandler: ErrorHandlerInterface

  constructor({ postgresOrm, tenantContext, errorHandler }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.tenantContext = tenantContext
    this.errorHandler = errorHandler
  }

  // Contexte lu au moment de l'écriture : null hors requête (runAsSystem).
  private get contextColumns(): {
    establishmentId: string | null
    serviceId: string | null
  } {
    const store = this.tenantContext.peek()
    if (store?.kind !== 'tenant') {
      return { establishmentId: null, serviceId: null }
    }
    return {
      establishmentId: store.tenant.establishmentId,
      serviceId: store.tenant.serviceId,
    }
  }

  // `client` : transaction de `bootstrapSuperAdmin`, pour que journal et écriture tombent ensemble.
  // Try/catch : un message Prisma brut recopierait le `data`.
  async create(
    params: ActivityLogCreateEntityRepo,
    client: PrimaTransactionClient = this.prisma,
  ): Promise<{ id: string }> {
    try {
      return await client.activityLog.create({
        data: {
          ...params,
          restoreData: params.restoreData as Prisma.InputJsonObject | undefined,
          ...this.contextColumns,
        },
        select: { id: true },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'ActivityLog',
        error: err,
      })
    }
  }

  // Périmètre de lecture et de purge. Contexte d'établissement : tout l'établissement, lignes sans
  // service comprises, resserré par `filters.serviceId`. Contexte de service : ce service seul,
  // `filters` ignoré.
  private scopeFilter(filters: ActivityLogScopeFilters = {}) {
    const { serviceId } = this.tenantContext.current()
    if (serviceId !== null) {
      return { serviceId }
    }
    return filters.serviceId ? { serviceId: filters.serviceId } : {}
  }

  async findMany({
    page,
    pageSize = PAGE_SIZE,
    action,
    userID,
    user,
    from,
    serviceId,
  }: ActivityLogFindManyParams): Promise<ActivityLogFindManyResult> {
    const where = {
      ...this.tenantContext.establishmentScope(),
      ...this.scopeFilter({ serviceId }),
      // `action` : une ou plusieurs actions, separees par des virgules.
      ...(action ? { action: { in: action.split(',') } } : {}),
      ...(userID ? { userID } : {}),
      ...(from ? { createdAt: { gte: from } } : {}),
      // Chaque mot doit figurer dans le prénom ou le nom de l'auteur. `AND` : `scopeFilter` peut déjà poser un `OR`.
      ...(user ? { AND: this.userSearchFilter(user) } : {}),
    }
    const [data, total] = await Promise.all([
      this.prisma.activityLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        omit: { restoreData: true },
      }),
      this.prisma.activityLog.count({ where }),
    ])
    return { data, total, page, pageSize }
  }

  private userSearchFilter(user: string) {
    return user
      .split(/\s+/)
      .filter(Boolean)
      .map((mot) => ({
        OR: [
          { userFirstName: { contains: mot, mode: 'insensitive' as const } },
          { userLastName: { contains: mot, mode: 'insensitive' as const } },
        ],
      }))
  }

  // `GET /super-admin/access-log` (source=activite), à l'échelle de la plateforme, seule lecture qui
  // atteint les lignes sans établissement (script d'amorçage). Lecture du contexte avant la première
  // suspension, voir `runAsSuperAdmin`.
  async findAllPlatformWide(
    filters: PlatformAccessLogFilters,
  ): Promise<PlatformAccessLogPage> {
    const where = {
      // Le booléen « sans établissement » l'emporte sur un identifiant.
      ...(filters.sansEtablissement
        ? { establishmentId: null }
        : filters.establishmentId
          ? { establishmentId: filters.establishmentId }
          : {}),
      ...platformCompteFilter(filters.compte),
      ...(filters.action ? { action: filters.action } : {}),
    }
    try {
      return await this.tenantContext.runAsSuperAdmin(async () => {
        // `Promise.all` crée les deux promesses avant la première suspension, dans le même contexte.
        const [data, total] = await Promise.all([
          this.prisma.activityLog.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip: (filters.page - 1) * filters.pageSize,
            take: filters.pageSize,
            omit: { restoreData: true },
          }),
          this.prisma.activityLog.count({ where }),
        ])
        return { data, total }
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'ActivityLog',
        error: err,
      })
    }
  }

  async findPlanningDeletion(id: string): Promise<PlanningDeletionRepo | null> {
    const { establishmentId, serviceId } = this.tenantContext.scope()
    try {
      return await this.prisma.activityLog.findFirst({
        where: { id, establishmentId, serviceId, action: 'planning.deleted' },
        select: {
          id: true,
          entityType: true,
          entityID: true,
          restoreData: true,
          restoredAt: true,
        },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'ActivityLog',
        error: err,
      })
    }
  }

  // Un seul appelant gagne : le `where restoredAt: null` départage les restaurations simultanées.
  async claimRestore(id: string): Promise<boolean> {
    const { establishmentId, serviceId } = this.tenantContext.scope()
    try {
      const { count } = await this.prisma.activityLog.updateMany({
        where: { id, establishmentId, serviceId, restoredAt: null },
        data: { restoredAt: new Date() },
      })
      return count === 1
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'ActivityLog',
        error: err,
      })
    }
  }

  async releaseRestore(id: string): Promise<void> {
    const { establishmentId, serviceId } = this.tenantContext.scope()
    try {
      await this.prisma.activityLog.updateMany({
        where: { id, establishmentId, serviceId },
        data: { restoredAt: null },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'ActivityLog',
        error: err,
      })
    }
  }

  // Sous runAsSystem (purge planifiee) : toute la table. Sous un tenant : le
  // meme perimetre que la lecture, pour que tout ce qui s'affiche soit
  // purgeable et que rien d'autre ne le soit.
  async deleteOlderThan(
    date: Date,
    filters: ActivityLogScopeFilters = {},
  ): Promise<number> {
    const store = this.tenantContext.peek()
    const where =
      store?.kind === 'tenant'
        ? {
            establishmentId: store.tenant.establishmentId,
            ...this.scopeFilter(filters),
            createdAt: { lt: date },
          }
        : { createdAt: { lt: date } }
    const result = await this.prisma.activityLog.deleteMany({ where })
    return result.count
  }
}

export { ActivityLogRepository }
