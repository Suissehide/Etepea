import type {
  LetterTemplateEntity,
  LetterTemplateWrite,
  PatientDocumentCreate,
  PatientDocumentEntity,
} from '../../../domain/courrier.domain.interface'

export type LetterTemplateRepoUpdate = Partial<LetterTemplateWrite> & {
  displayOrder?: number
  archivedAt?: Date | null
}

export interface CourrierRepositoryInterface {
  countTemplates: () => Promise<number>
  findTemplates: (archived: boolean) => Promise<LetterTemplateEntity[]>
  findTemplate: (id: string) => Promise<LetterTemplateEntity | null>
  createTemplates: (
    rows: (LetterTemplateWrite & { displayOrder: number })[],
  ) => Promise<void>
  createTemplate: (
    params: LetterTemplateWrite & { displayOrder: number },
  ) => Promise<LetterTemplateEntity>
  updateTemplate: (
    id: string,
    params: LetterTemplateRepoUpdate,
  ) => Promise<LetterTemplateEntity>
  findDocuments: (patientId: string) => Promise<PatientDocumentEntity[]>
  createDocument: (
    params: PatientDocumentCreate & {
      patientId: string
      authorName: string | null
    },
  ) => Promise<PatientDocumentEntity>
}
