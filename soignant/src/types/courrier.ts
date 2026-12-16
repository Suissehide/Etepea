export type LetterTemplate = {
  id: string
  name: string
  description: string | null
  body: string
  displayOrder: number
  archivedAt: string | null
  updatedAt: string
}

// Destinataire figé à la génération du courrier.
export type DestinataireCourrier = {
  copie: boolean
  nom: string
  qualite?: string | null
  adresse?: string | null
  mssante?: string | null
  correspondentId?: string | null
  patient?: boolean
}

export type PatientDocument = {
  id: string
  title: string
  recipient: string | null
  recipients: DestinataireCourrier[]
  content: string
  authorName: string | null
  createdAt: string
}
