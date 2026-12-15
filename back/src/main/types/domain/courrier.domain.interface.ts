import type { LetterTemplate, PatientDocument } from '../../../generated/client'

export type LetterTemplateEntity = LetterTemplate
export type PatientDocumentEntity = PatientDocument

export type LetterTemplateWrite = {
  name: string
  description?: string | null
  body: string
}
export type LetterTemplateUpdate = Partial<LetterTemplateWrite> & {
  displayOrder?: number
  archived?: boolean
}
export type PatientDocumentCreate = {
  title: string
  recipient?: string | null
  content: string
}

export interface CourrierDomainInterface {
  findTemplates: (archived?: boolean) => Promise<LetterTemplateEntity[]>
  createTemplate: (params: LetterTemplateWrite) => Promise<LetterTemplateEntity>
  updateTemplate: (
    id: string,
    params: LetterTemplateUpdate,
  ) => Promise<LetterTemplateEntity>
  findDocuments: (patientId: string) => Promise<PatientDocumentEntity[]>
  createDocument: (
    patientId: string,
    params: PatientDocumentCreate,
    userID: string,
  ) => Promise<PatientDocumentEntity>
}
