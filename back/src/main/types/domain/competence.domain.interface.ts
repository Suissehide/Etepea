import type { Competence } from '../../../generated/client'

export type CompetenceEntity = Competence
export type CompetenceDimension = 'auto_soins' | 'adaptation'

export type CompetenceCreateEntity = {
  label: string
  dimension: CompetenceDimension
  thematicIds?: string[]
}

export type CompetenceUpdateEntity = Partial<CompetenceCreateEntity> & {
  displayOrder?: number
  archived?: boolean
}

export interface CompetenceDomainInterface {
  findAll: (archived?: boolean) => Promise<CompetenceEntity[]>
  create: (params: CompetenceCreateEntity) => Promise<CompetenceEntity>
  update: (
    id: string,
    params: CompetenceUpdateEntity,
  ) => Promise<CompetenceEntity>
}
