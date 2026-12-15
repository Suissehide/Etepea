import type { DiagnosticEducatif } from '../../../generated/client'
import type { DiagnosticAnswers } from '../../utils/diagnostic-modele'

export type DiagnosticEducatifEntity = Omit<DiagnosticEducatif, 'answers'> & {
  answers: DiagnosticAnswers
}

// Le repository pose serviceId/establishmentId lui-même : l'appelant ne les fournit pas.
export type DiagnosticEducatifCreateEntity = {
  patientId: string
  templateId: string
  title?: string | null
  answers?: DiagnosticAnswers
}

// `answers` est un correctif : seules les questions nommees changent.
export type DiagnosticEducatifUpdateEntity = {
  title?: string | null
  answers?: DiagnosticAnswers
}

export interface DiagnosticEducatifDomainInterface {
  findByPatientID: (patientId: string) => Promise<DiagnosticEducatifEntity[]>
  findByID: (id: string) => Promise<DiagnosticEducatifEntity>
  create: (
    params: DiagnosticEducatifCreateEntity,
    userID: string,
  ) => Promise<DiagnosticEducatifEntity>
  update: (
    id: string,
    params: DiagnosticEducatifUpdateEntity,
    userID: string,
  ) => Promise<DiagnosticEducatifEntity>
  delete: (id: string) => Promise<DiagnosticEducatifEntity>
}
