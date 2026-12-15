import type { IocContainer } from '../../../types/application/ioc'
import type {
  CompetenceCreateEntity,
  CompetenceEntity,
} from '../../../types/domain/competence.domain.interface'
import type {
  CompetenceRepositoryInterface,
  CompetenceRepoUpdate,
} from '../../../types/infra/orm/repositories/competence.repository.interface'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import type { PostgresPrismaClient } from '../postgres-client'

class CompetenceRepository implements CompetenceRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.tenantContext = tenantContext
  }

  private get scope() {
    return this.tenantContext.scope()
  }

  findAll(archived: boolean): Promise<CompetenceEntity[]> {
    return this.prisma.competence.findMany({
      where: { ...this.scope, archivedAt: archived ? { not: null } : null },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
    })
  }

  findByID(id: string): Promise<CompetenceEntity | null> {
    return this.prisma.competence.findFirst({ where: { id, ...this.scope } })
  }

  create(
    params: CompetenceCreateEntity & { displayOrder: number },
  ): Promise<CompetenceEntity> {
    return this.prisma.competence.create({
      data: { ...params, ...this.scope },
    })
  }

  update(id: string, params: CompetenceRepoUpdate): Promise<CompetenceEntity> {
    return this.prisma.competence.update({
      where: { id_serviceId: { id, serviceId: this.scope.serviceId } },
      data: params,
    })
  }
}

export { CompetenceRepository }
