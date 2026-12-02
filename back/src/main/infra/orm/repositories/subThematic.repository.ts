import Boom from '@hapi/boom'

import {
  Prisma,
  type SubThematic,
  type Thematic,
} from '../../../../generated/client'
import type { IocContainer } from '../../../types/application/ioc'
import type {
  SubThematicEntityRepo,
  SubThematicRepositoryInterface,
  SubThematicWriteEntityRepo,
} from '../../../types/infra/orm/repositories/subThematic.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import PrismaErrorCodes from '../error-codes-prisma'
import type { PostgresPrismaClient } from '../postgres-client'

const withThematics = {
  include: {
    thematicLinks: {
      include: { thematic: { select: { id: true, name: true } } },
    },
  },
} as const

type Row = SubThematic & {
  thematicLinks: { thematic: Pick<Thematic, 'id' | 'name'> }[]
}

const flatten = ({ thematicLinks, ...sub }: Row): SubThematicEntityRepo => ({
  ...sub,
  thematics: thematicLinks.map((link) => link.thematic),
})

class SubThematicRepository implements SubThematicRepositoryInterface {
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

  async findAll(archived = false): Promise<SubThematicEntityRepo[]> {
    const rows = await this.prisma.subThematic.findMany({
      where: { ...this.scope, archivedAt: archived ? { not: null } : null },
      ...withThematics,
    })
    return rows.map(flatten)
  }

  // Ne filtre pas les archivées : un rendez-vous qui en porte une doit rester réenregistrable.
  async findByID(subThematicID: string): Promise<SubThematicEntityRepo> {
    try {
      const row = await this.prisma.subThematic.findUniqueOrThrow({
        where: {
          id_serviceId: { id: subThematicID, serviceId: this.scope.serviceId },
        },
        ...withThematics,
      })
      return flatten(row)
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'SubThematic',
        error: err,
      })
    }
  }

  private links(thematicIDs: string[]) {
    return thematicIDs.map((thematicId) => ({
      thematicId,
      establishmentId: this.scope.establishmentId,
    }))
  }

  private async nomDejaPris(err: unknown, name?: string): Promise<never> {
    if (
      name !== undefined &&
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === PrismaErrorCodes.OPERATION_FAILED_ON_UNIQUE_CONSTRAINT
    ) {
      const existante = await this.prisma.subThematic.findFirst({
        where: { ...this.scope, name },
        select: { archivedAt: true },
      })
      throw Boom.conflict(
        existante?.archivedAt
          ? `Une sous-thématique supprimée s'appelle déjà « ${name} » : restaurez-la depuis « Supprimées ».`
          : `Une sous-thématique s'appelle déjà « ${name} ».`,
      )
    }
    throw this.errorHandler.boomErrorFromPrismaError({
      entityName: 'SubThematic',
      error: err,
    })
  }

  async create({
    name,
    duration,
    role,
    thematicIDs = [],
  }: SubThematicWriteEntityRepo & {
    name: string
    duration: number
  }): Promise<SubThematicEntityRepo> {
    try {
      const row = await this.prisma.subThematic.create({
        data: {
          name,
          duration,
          role,
          ...this.scope,
          thematicLinks: { create: this.links(thematicIDs) },
        },
        ...withThematics,
      })
      return flatten(row)
    } catch (err) {
      return this.nomDejaPris(err, name)
    }
  }

  async update(
    subThematicID: string,
    { name, duration, role, thematicIDs, archived }: SubThematicWriteEntityRepo,
  ): Promise<SubThematicEntityRepo> {
    try {
      const row = await this.prisma.subThematic.update({
        where: {
          id_serviceId: { id: subThematicID, serviceId: this.scope.serviceId },
        },
        data: {
          name,
          duration,
          role,
          ...(archived !== undefined && {
            archivedAt: archived ? new Date() : null,
          }),
          ...(thematicIDs && {
            thematicLinks: { deleteMany: {}, create: this.links(thematicIDs) },
          }),
        },
        ...withThematics,
      })
      return flatten(row)
    } catch (err) {
      return this.nomDejaPris(err, name)
    }
  }
}

export { SubThematicRepository }
