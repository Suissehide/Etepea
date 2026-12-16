import type {
  Correspondent,
  PatientCorrespondent,
} from '../../../generated/client'

export type CorrespondentEntity = Correspondent & { patientCount: number }

export type CorrespondentWrite = {
  name: string
  specialty?: string | null
  rpps?: string | null
  address?: string | null
  phone?: string | null
  mssante?: string | null
}
export type CorrespondentUpdate = Partial<CorrespondentWrite> & {
  archived?: boolean
}

export type CorrespondentPatient = {
  patientId: string
  firstName: string
  lastName: string
  role: string | null
  isTreatingPhysician: boolean
}

export type PatientCorrespondentEntity = PatientCorrespondent & {
  correspondent: Correspondent
}
export type PatientCorrespondentCreate = {
  correspondentId: string
  role?: string | null
  isTreatingPhysician?: boolean
}
export type PatientCorrespondentUpdate = {
  role?: string | null
  isTreatingPhysician?: boolean
}

export interface CorrespondentDomainInterface {
  findAll: (archived?: boolean) => Promise<CorrespondentEntity[]>
  create: (params: CorrespondentWrite) => Promise<CorrespondentEntity>
  update: (
    id: string,
    params: CorrespondentUpdate,
  ) => Promise<CorrespondentEntity>
  findPatients: (id: string) => Promise<CorrespondentPatient[]>
  findForPatient: (patientId: string) => Promise<PatientCorrespondentEntity[]>
  link: (
    patientId: string,
    params: PatientCorrespondentCreate,
    userID: string,
  ) => Promise<PatientCorrespondentEntity>
  updateLink: (
    patientId: string,
    linkId: string,
    params: PatientCorrespondentUpdate,
    userID: string,
  ) => Promise<PatientCorrespondentEntity>
  unlink: (patientId: string, linkId: string, userID: string) => Promise<void>
}
