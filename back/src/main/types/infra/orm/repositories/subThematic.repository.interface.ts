import type {
  SubThematic,
  Thematic,
  ThematicRole,
} from '../../../../../generated/client'

export type SubThematicEntityRepo = SubThematic & {
  thematics: Pick<Thematic, 'id' | 'name'>[]
}
export type SubThematicWriteEntityRepo = {
  name?: string
  duration?: number
  role?: ThematicRole | null
  thematicIDs?: string[]
  // `true` archive, `false` restaure.
  archived?: boolean
}

export interface SubThematicRepositoryInterface {
  findAll: (archived?: boolean) => Promise<SubThematicEntityRepo[]>
  findByID: (subThematicID: string) => Promise<SubThematicEntityRepo>
  create: (
    params: Required<Pick<SubThematicWriteEntityRepo, 'name' | 'duration'>> &
      SubThematicWriteEntityRepo,
  ) => Promise<SubThematicEntityRepo>
  update: (
    subThematicID: string,
    params: SubThematicWriteEntityRepo,
  ) => Promise<SubThematicEntityRepo>
}
