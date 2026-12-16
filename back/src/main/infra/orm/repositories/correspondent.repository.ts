import type { Correspondent } from '../../../../generated/client'
import type { IocContainer } from '../../../types/application/ioc'
import type {
  CorrespondentEntity,
  CorrespondentWrite,
  PatientCorrespondentEntity,
  PatientCorrespondentUpdate,
} from '../../../types/domain/correspondent.domain.interface'
import type {
  CorrespondentRepositoryInterface,
  CorrespondentRepoUpdate,
} from '../../../types/infra/orm/repositories/correspondent.repository.interface'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import type { PostgresPrismaClient } from '../postgres-client'

class CorrespondentRepository implements CorrespondentRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.tenantContext = tenantContext
  }

  private get scope() {
    return this.tenantContext.scope()
  }

  // `_count` est refusé par la garde de tenant : on compte les dossiers à part, filtrés par service.
  private async avecNombres(
    rows: Correspondent[],
  ): Promise<CorrespondentEntity[]> {
    if (rows.length === 0) {
      return []
    }
    const groupes = await this.prisma.patientCorrespondent.groupBy({
      by: ['correspondentId'],
      where: { ...this.scope, correspondentId: { in: rows.map((r) => r.id) } },
      _count: { _all: true },
    })
    const nombres = new Map(
      groupes.map((g) => [g.correspondentId, g._count._all]),
    )
    return rows.map((r) => ({ ...r, patientCount: nombres.get(r.id) ?? 0 }))
  }

  async findAll(archived: boolean): Promise<CorrespondentEntity[]> {
    const rows = await this.prisma.correspondent.findMany({
      where: { ...this.scope, archivedAt: archived ? { not: null } : null },
      orderBy: { name: 'asc' },
    })
    return this.avecNombres(rows)
  }

  async find(id: string): Promise<CorrespondentEntity | null> {
    const row = await this.prisma.correspondent.findFirst({
      where: { id, ...this.scope },
    })
    return row ? ((await this.avecNombres([row]))[0] ?? null) : null
  }

  async create(params: CorrespondentWrite): Promise<CorrespondentEntity> {
    const row = await this.prisma.correspondent.create({
      data: { ...params, ...this.scope },
    })
    return { ...row, patientCount: 0 }
  }

  async update(
    id: string,
    params: CorrespondentRepoUpdate,
  ): Promise<CorrespondentEntity> {
    const row = await this.prisma.correspondent.update({
      where: { id_serviceId: { id, serviceId: this.scope.serviceId } },
      data: params,
    })
    const [avecNombre] = await this.avecNombres([row])
    return avecNombre ?? { ...row, patientCount: 0 }
  }

  findLinksOf(correspondentId: string) {
    return this.prisma.patientCorrespondent.findMany({
      where: { correspondentId, ...this.scope },
      select: {
        patientId: true,
        role: true,
        isTreatingPhysician: true,
        serviceFile: {
          select: { patient: { select: { firstName: true, lastName: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  findForPatient(patientId: string): Promise<PatientCorrespondentEntity[]> {
    return this.prisma.patientCorrespondent.findMany({
      where: { patientId, ...this.scope },
      include: { correspondent: true },
      orderBy: [{ isTreatingPhysician: 'desc' }, { createdAt: 'asc' }],
    })
  }

  findLink(
    patientId: string,
    linkId: string,
  ): Promise<PatientCorrespondentEntity | null> {
    return this.prisma.patientCorrespondent.findFirst({
      where: { id: linkId, patientId, ...this.scope },
      include: { correspondent: true },
    })
  }

  createLink(params: {
    patientId: string
    correspondentId: string
    role: string | null
    isTreatingPhysician: boolean
  }): Promise<PatientCorrespondentEntity> {
    return this.prisma.patientCorrespondent.create({
      data: { ...params, ...this.scope },
      include: { correspondent: true },
    })
  }

  updateLink(
    linkId: string,
    params: PatientCorrespondentUpdate,
  ): Promise<PatientCorrespondentEntity> {
    return this.prisma.patientCorrespondent.update({
      where: { id_serviceId: { id: linkId, serviceId: this.scope.serviceId } },
      data: params,
      include: { correspondent: true },
    })
  }

  async clearTreatingPhysician(patientId: string): Promise<void> {
    await this.prisma.patientCorrespondent.updateMany({
      where: { patientId, isTreatingPhysician: true, ...this.scope },
      data: { isTreatingPhysician: false },
    })
  }

  async deleteLink(linkId: string): Promise<void> {
    await this.prisma.patientCorrespondent.delete({
      where: { id_serviceId: { id: linkId, serviceId: this.scope.serviceId } },
    })
  }
}

export { CorrespondentRepository }
