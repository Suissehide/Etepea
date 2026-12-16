// Miroir de back/src/main/utils/diagnostic-modele.ts.
export type QuestionType =
  | 'short_text'
  | 'long_text'
  | 'single_choice'
  | 'multi_choice'
  | 'scale'
  | 'yes_no'
  | 'number'
  | 'date'
  | 'competence'

export type DiagnosticQuestion = {
  id: string
  label: string
  type: QuestionType
  help?: string | null
  options?: string[] | null
  min?: number | null
  max?: number | null
  minLabel?: string | null
  maxLabel?: string | null
  unit?: string | null
  competenceId?: string | null
  // Obligatoire : signalée dans le diagnostic tant qu'elle est sans réponse.
  required?: boolean | null
  archivedAt?: string | null
}

export type DiagnosticSection = {
  id: string
  label: string
  group: string
  archivedAt?: string | null
  questions: DiagnosticQuestion[]
}

export type AnswerValue = string | number | boolean | string[] | null

export type DiagnosticAnswers = Record<string, AnswerValue>

export type DiagnosticEducatifTemplate = {
  id: string
  name: string
  description: string | null
  sections: DiagnosticSection[]
  isDefault: boolean
  presetId: string | null
  presetCopiedAt: string | null
  presetUpdatedAt?: string | null
  updatedAt: string
  archivedAt: string | null
}

export type DiagnosticEducatifPreset = {
  id: string
  name: string
  description: string | null
  sections: DiagnosticSection[]
  publishedAt: string | null
  archivedAt: string | null
  updatedAt: string
}

export type DiagnosticEducatif = {
  id: string
  createdAt: string
  updatedAt: string
  title: string | null
  patientId: string
  templateId: string
  answers: DiagnosticAnswers
}

export type CreateDiagnosticEducatifTemplateParams = {
  name?: string
  description?: string | null
  sections?: DiagnosticSection[]
  isDefault?: boolean
  presetId?: string
}

export type UpdateDiagnosticEducatifTemplateParams = {
  id: string
  name?: string
  description?: string | null
  sections?: DiagnosticSection[]
  isDefault?: boolean
  archived?: boolean
}

export type CreateDiagnosticEducatifParams = {
  patientId: string
  templateId: string
  title?: string | null
}

export type UpdateDiagnosticEducatifParams = {
  id: string
  patientId: string
  title?: string | null
  answers?: DiagnosticAnswers
}
