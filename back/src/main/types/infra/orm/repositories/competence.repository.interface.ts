import type {
  CompetenceCreateEntity,
  CompetenceEntity,
} from '../../../domain/competence.domain.interface'

export type CompetenceRepoUpdate = Partial<CompetenceCreateEntity> & {
  displayOrder?: number
  archivedAt?: Date | null
}

export interface CompetenceRepositoryInterface {
  findAll: (archived: boolean) => Promise<CompetenceEntity[]>
  findByID: (id: string) => Promise<CompetenceEntity | null>
  create: (
    params: CompetenceCreateEntity & { displayOrder: number },
  ) => Promise<CompetenceEntity>
  update: (
    id: string,
    params: CompetenceRepoUpdate,
  ) => Promise<CompetenceEntity>
}
