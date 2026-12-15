export type LetterTemplate = {
  id: string
  name: string
  description: string | null
  body: string
  displayOrder: number
  archivedAt: string | null
  updatedAt: string
}

export type PatientDocument = {
  id: string
  title: string
  recipient: string | null
  content: string
  authorName: string | null
  createdAt: string
}
