import type { IocContainer } from '../../../types/application/ioc'
import type {
  PatientAccessLogCreateEntityRepo,
  PatientAccessLogEntityRepo,
  PatientAccessLogPage,
  PatientAccessLogPageParams,
  PatientAccessLogRepositoryInterface,
  PlatformAccessLogFilters,
} from '../../../types/infra/orm/repositories/patientAccessLog.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import { platformCompteFilter } from '../../../utils/platform-access-log-filters'
import type { PostgresPrismaClient } from '../postgres-client'

// `scope()` à chaque appel : un accès se journalise toujours dans un service.
// `findByPatientInEstablishment` traverse les services sous `runAsSystem`, avec ses bornes capturées
// avant et portées par la requête. Reclasser `PatientAccessLog` en modèle d'établissement a été
// écarté : la preuve de monotonie y perdait 855 refus, dans tous les contextes.
class PatientAccessLogRepository
  implements PatientAccessLogRepositoryInterface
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

  private get establishmentScope() {
    return this.tenantContext.establishmentScope()
  }

  // `await` dans la méthode : lire le scope avant l'appel Prisma, dans la portée du contexte.
  async create(
    params: PatientAccessLogCreateEntityRepo,
  ): Promise<PatientAccessLogEntityRepo> {
    try {
      return await this.prisma.patientAccessLog.create({
        data: { ...params, ...this.scope },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'PatientAccessLog',
        error: err,
      })
    }
  }

  // Scope lu une fois pour la page et le total ; le total rend la dernière page atteignable.
  async findByPatientInService(
    patientId: string,
    { page, pageSize }: PatientAccessLogPageParams,
  ): Promise<PatientAccessLogPage> {
    const where = { patientId, ...this.scope }
    try {
      const [data, total] = await Promise.all([
        this.prisma.patientAccessLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        this.prisma.patientAccessLog.count({ where }),
      ])
      return { data, total }
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'PatientAccessLog',
        error: err,
      })
    }
  }

  // Borne lue hors du rappel `runAsSystem`, `await` à l'intérieur (requête Prisma paresseuse).
  async findByPatientInEstablishment(
    patientId: string,
    { page, pageSize }: PatientAccessLogPageParams,
  ): Promise<PatientAccessLogPage> {
    const { establishmentId } = this.establishmentScope
    const where = { patientId, establishmentId }
    try {
      return await this.tenantContext.runAsSystem(async () => {
        // Les deux promesses sont créées avant la première suspension.
        const [data, total] = await Promise.all([
          this.prisma.patientAccessLog.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          this.prisma.patientAccessLog.count({ where }),
        ])
        return { data, total }
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'PatientAccessLog',
        error: err,
      })
    }
  }

  // `GET /super-admin/access-log`, à l'échelle de la plateforme, déclaré dans SUPERADMIN_OPERATIONS.
  // Le rappel doit lire le contexte avant sa première suspension : un rappel synchrone nu le perd ici,
  // la requête Prisma étant paresseuse.
  async findAllPlatformWide(
    filters: PlatformAccessLogFilters,
  ): Promise<PatientAccessLogPage> {
    const where = {
      // `sansEtablissement` ignoré : `establishmentId` n'est pas nullable, le schéma HTTP refuse la combinaison.
      ...(filters.establishmentId
        ? { establishmentId: filters.establishmentId }
        : {}),
      ...platformCompteFilter(filters.compte),
      ...(filters.action ? { action: filters.action } : {}),
    }
    try {
      return await this.tenantContext.runAsSuperAdmin(async () => {
        // `count` doit rester déclaré dans SUPERADMIN_OPERATIONS pour la pagination.
        const [data, total] = await Promise.all([
          this.prisma.patientAccessLog.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip: (filters.page - 1) * filters.pageSize,
            take: filters.pageSize,
          }),
          this.prisma.patientAccessLog.count({ where }),
        ])
        return { data, total }
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'PatientAccessLog',
        error: err,
      })
    }
  }

  // Purge planifiée sous `runAsSystem` : toute la table. Pas de try/catch : l'appelant ne journalise
  // que la classe de l'erreur, le message Prisma recopierait le `data`.
  async deleteOlderThan(date: Date): Promise<number> {
    const store = this.tenantContext.peek()
    const where =
      store?.kind === 'tenant'
        ? { ...this.scope, createdAt: { lt: date } }
        : { createdAt: { lt: date } }
    const result = await this.prisma.patientAccessLog.deleteMany({ where })
    return result.count
  }
}

export { PatientAccessLogRepository }
