import type {
  CorrespondentEntity,
  CorrespondentWrite,
  PatientCorrespondentEntity,
  PatientCorrespondentUpdate,
} from '../../../domain/correspondent.domain.interface'

export type CorrespondentRepoUpdate = Partial<CorrespondentWrite> & {
  archivedAt?: Date | null
}

export interface CorrespondentRepositoryInterface {
  findAll: (archived: boolean) => Promise<CorrespondentEntity[]>
  find: (id: string) => Promise<CorrespondentEntity | null>
  create: (params: CorrespondentWrite) => Promise<CorrespondentEntity>
  update: (
    id: string,
    params: CorrespondentRepoUpdate,
  ) => Promise<CorrespondentEntity>
  findLinksOf: (correspondentId: string) => Promise<
    {
      patientId: string
      role: string | null
      isTreatingPhysician: boolean
      serviceFile: { patient: { firstName: string; lastName: string } }
    }[]
  >
  findForPatient: (patientId: string) => Promise<PatientCorrespondentEntity[]>
  findLink: (
    patientId: string,
    linkId: string,
  ) => Promise<PatientCorrespondentEntity | null>
  createLink: (params: {
    patientId: string
    correspondentId: string
    role: string | null
    isTreatingPhysician: boolean
  }) => Promise<PatientCorrespondentEntity>
  updateLink: (
    linkId: string,
    params: PatientCorrespondentUpdate,
  ) => Promise<PatientCorrespondentEntity>
  clearTreatingPhysician: (patientId: string) => Promise<void>
  deleteLink: (linkId: string) => Promise<void>
}
