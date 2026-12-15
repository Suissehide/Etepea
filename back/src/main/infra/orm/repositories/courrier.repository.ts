import type { IocContainer } from '../../../types/application/ioc'
import type {
  LetterTemplateEntity,
  LetterTemplateWrite,
  PatientDocumentCreate,
  PatientDocumentEntity,
} from '../../../types/domain/courrier.domain.interface'
import type {
  CourrierRepositoryInterface,
  LetterTemplateRepoUpdate,
} from '../../../types/infra/orm/repositories/courrier.repository.interface'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import type { PostgresPrismaClient } from '../postgres-client'

class CourrierRepository implements CourrierRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.tenantContext = tenantContext
  }

  private get scope() {
    return this.tenantContext.scope()
  }

  countTemplates(): Promise<number> {
    return this.prisma.letterTemplate.count({ where: this.scope })
  }

  findTemplates(archived: boolean): Promise<LetterTemplateEntity[]> {
    return this.prisma.letterTemplate.findMany({
      where: { ...this.scope, archivedAt: archived ? { not: null } : null },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
    })
  }

  findTemplate(id: string): Promise<LetterTemplateEntity | null> {
    return this.prisma.letterTemplate.findFirst({
      where: { id, ...this.scope },
    })
  }

  async createTemplates(
    rows: (LetterTemplateWrite & { displayOrder: number })[],
  ): Promise<void> {
    const scope = this.scope
    await this.prisma.letterTemplate.createMany({
      data: rows.map((r) => ({ ...r, ...scope })),
    })
  }

  createTemplate(
    params: LetterTemplateWrite & { displayOrder: number },
  ): Promise<LetterTemplateEntity> {
    return this.prisma.letterTemplate.create({
      data: { ...params, ...this.scope },
    })
  }

  updateTemplate(
    id: string,
    params: LetterTemplateRepoUpdate,
  ): Promise<LetterTemplateEntity> {
    return this.prisma.letterTemplate.update({
      where: { id_serviceId: { id, serviceId: this.scope.serviceId } },
      data: params,
    })
  }

  findDocuments(patientId: string): Promise<PatientDocumentEntity[]> {
    return this.prisma.patientDocument.findMany({
      where: { patientId, ...this.scope },
      orderBy: { createdAt: 'desc' },
    })
  }

  createDocument(
    params: PatientDocumentCreate & {
      patientId: string
      authorName: string | null
    },
  ): Promise<PatientDocumentEntity> {
    return this.prisma.patientDocument.create({
      data: { ...params, ...this.scope },
    })
  }
}

export { CourrierRepository }
