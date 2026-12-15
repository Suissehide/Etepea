import Boom from '@hapi/boom'

import type { IocContainer } from '../types/application/ioc'
import type {
  CompetenceCreateEntity,
  CompetenceDomainInterface,
  CompetenceEntity,
  CompetenceUpdateEntity,
} from '../types/domain/competence.domain.interface'
import type { CompetenceRepositoryInterface } from '../types/infra/orm/repositories/competence.repository.interface'

class CompetenceDomain implements CompetenceDomainInterface {
  private readonly competenceRepository: CompetenceRepositoryInterface

  constructor({ competenceRepository }: IocContainer) {
    this.competenceRepository = competenceRepository
  }

  findAll(archived = false): Promise<CompetenceEntity[]> {
    return this.competenceRepository.findAll(archived)
  }

  async create(params: CompetenceCreateEntity): Promise<CompetenceEntity> {
    const existantes = await this.competenceRepository.findAll(false)
    return this.competenceRepository.create({
      ...params,
      displayOrder: existantes.length,
    })
  }

  async update(
    id: string,
    { archived, ...params }: CompetenceUpdateEntity,
  ): Promise<CompetenceEntity> {
    if (!(await this.competenceRepository.findByID(id))) {
      throw Boom.notFound('Compétence introuvable')
    }
    return this.competenceRepository.update(id, {
      ...params,
      ...(archived === undefined
        ? {}
        : { archivedAt: archived ? new Date() : null }),
    })
  }
}

export { CompetenceDomain }
