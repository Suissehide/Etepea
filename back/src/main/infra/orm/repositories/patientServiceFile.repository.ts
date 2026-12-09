import { Prisma } from '../../../../generated/client'
import type { IocContainer } from '../../../types/application/ioc'
import type {
  PatientServiceFileDeactivationImpactRepo,
  PatientServiceFileEntityRepo,
  PatientServiceFileRepositoryInterface,
  PatientServiceFileUpsertEntityRepo,
} from '../../../types/infra/orm/repositories/patientServiceFile.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import PrismaErrorCodes from '../error-codes-prisma'
import type { PostgresPrismaClient } from '../postgres-client'

class PatientServiceFileRepository
  implements PatientServiceFileRepositoryInterface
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

  findByPatient(
    patientId: string,
  ): Promise<PatientServiceFileEntityRepo | null> {
    return this.prisma.patientServiceFile.findFirst({
      where: { patientId, ...this.scope },
    })
  }

  // Crée le sous-dossier à la première écriture, le met à jour ensuite. Autre point de création : ensureExists.
  async upsert(
    patientId: string,
    params: PatientServiceFileUpsertEntityRepo,
  ): Promise<PatientServiceFileEntityRepo> {
    try {
      return await this.prisma.patientServiceFile.upsert({
        where: {
          patientId_serviceId: { patientId, serviceId: this.scope.serviceId },
        },
        create: { ...params, patientId, ...this.scope },
        update: params,
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'PatientServiceFile',
        error: err,
      })
    }
  }

  async writeValues(
    patientId: string,
    expected: { data: Prisma.JsonValue; clinicalData: Prisma.JsonValue },
    next: { data: Prisma.JsonObject; clinicalData: Prisma.JsonObject },
  ): Promise<boolean> {
    const { count } = await this.prisma.patientServiceFile.updateMany({
      where: {
        patientId,
        ...this.scope,
        data: { equals: expected.data ?? {} },
        clinicalData: { equals: expected.clinicalData ?? {} },
      },
      data: { data: next.data, clinicalData: next.clinicalData },
    })
    return count === 1
  }

  // Garantit que le sous-dossier existe : requis avant d'écrire `EnrollmentIssue` ou `DiagnosticEducatif`
  // (clé étrangère composite), et appelé aussi par `PatientDomain.create` pour qu'un patient créé sans
  // parcours reste visible dans son service.
  // `AppointmentPatient` et `PatientPathwayPriority` n'ont pas cette clé étrangère : s'ils la gagnent,
  // ajouter l'appel en même temps (patientServiceFile-coverage.test.ts le signale).
  async ensureExists(patientId: string): Promise<void> {
    try {
      await this.prisma.patientServiceFile.upsert({
        where: {
          patientId_serviceId: { patientId, serviceId: this.scope.serviceId },
        },
        create: { patientId, ...this.scope },
        update: {},
      })
    } catch (err) {
      // Deux rattachements concurrents peuvent heurter l'unicité `(patientId, serviceId)` : le sous-dossier
      // existe, c'est tout ce qui est promis.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === PrismaErrorCodes.OPERATION_FAILED_ON_UNIQUE_CONSTRAINT
      ) {
        return
      }
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'PatientServiceFile',
        error: err,
      })
    }
  }

  // Traversée de frontière assumée entre services. `runAsSystem` retire toute exigence du garde-fou :
  // les bornes (même établissement, autre service) sont capturées avant et portées par la requête
  // elle-même (repository-scope.test.ts les vérifie). Le filtre `establishmentId` reste utile si la
  // clé étrangère composite cède.
  // Ne rend qu'un booléen ; `select: { patientId }` pour ne faire transiter aucun identifiant de
  // l'autre service.
  // `await` à l'intérieur du rappel : la requête Prisma est paresseuse et partirait hors du mode
  // système, une fois le contexte restauré.
  async estSuiviAilleurs(patientId: string): Promise<boolean> {
    const { serviceId, establishmentId } = this.scope
    const autreSousDossier = await this.tenantContext.runAsSystem(async () => {
      return await this.prisma.patientServiceFile.findFirst({
        where: {
          patientId,
          establishmentId,
          serviceId: { not: serviceId },
        },
        select: { patientId: true },
      })
    })
    return autreSousDossier !== null
  }

  // Autre traversée assumée, depuis l'administration d'établissement : bornes reçues explicitement de
  // l'appelant, qui les a vérifiées. Ne rend que deux nombres.
  // Seul un autre service actif protège de l'invisibilité, d'où le filtre `deactivatedAt: null`.
  // `estSuiviAilleurs` répond à une autre question (un sous-dossier existe-t-il ailleurs) et reste vrai
  // même si l'ailleurs est désactivé : ne pas aligner les deux.
  async impactDesactivation(
    serviceId: string,
    establishmentId: string,
  ): Promise<PatientServiceFileDeactivationImpactRepo> {
    return await this.tenantContext.runAsSystem(async () => {
      const suivisIci = await this.prisma.patientServiceFile.findMany({
        where: { serviceId, establishmentId },
        select: { patientId: true },
      })
      if (suivisIci.length === 0) {
        return { suivisIci: 0, suivisNullePartAilleurs: 0 }
      }
      const patientIds = suivisIci.map((row) => row.patientId)
      const suivisAilleursParmiEux =
        await this.prisma.patientServiceFile.findMany({
          where: {
            establishmentId,
            patientId: { in: patientIds },
            serviceId: { not: serviceId },
            service: { deactivatedAt: null },
          },
          select: { patientId: true },
        })
      const suiviAilleursIds = new Set(
        suivisAilleursParmiEux.map((row) => row.patientId),
      )
      const suivisNullePartAilleurs = patientIds.filter(
        (patientId) => !suiviAilleursIds.has(patientId),
      ).length
      return { suivisIci: patientIds.length, suivisNullePartAilleurs }
    })
  }
}

export { PatientServiceFileRepository }
