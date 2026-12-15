import type { FieldValues } from './serviceField.ts'

export type Patient = {
  id: string

  // Identity
  firstName: string
  lastName: string
  gender?: string
  birthDate?: string

  // Contact
  phone1?: string
  phone2?: string
  email?: string

  // Personal & Social Info
  distance?: string // Distance d'habitation
  educationLevel?: string // Niveau d’étude
  occupation?: string // Profession
  currentActivity?: string // Activité actuelle

  // Médecin traitant (MDS-41), destinataire des courriers.
  treatingPhysicianName?: string | null
  treatingPhysicianRpps?: string | null
  treatingPhysicianAddress?: string | null

  // Enrollment
  enrollmentIssues?: EnrollmentIssue[]

  // Suivi ailleurs : ce patient a-t-il au moins un sous-dossier dans un autre service du même
  // établissement. Vit sur le patient, pas sur `PatientServiceFile`
  // (`types/patientServiceFile.ts`) — voir `patient.domain.ts#findByID` (back).
  // N'apparaît que sur la lecture détaillée d'un patient (`patientDetailResponseSchema`),
  // pas sur les listes ni sur create/update.
  //
  // `?` ici est un VRAI optionnel, pas seulement "absent des listes" : même sur la lecture
  // détaillée, le champ est absent tant que le service courant n'a pas lui-même un sous-dossier
  // pour ce patient — jamais `false` dans ce cas, un `false` dirait « je sais, et c'est non ».
  // Sans cette garde, un `id` obtenu par la recherche (`PatientIdentityMatch`, qui elle ne porte
  // jamais ce champ) suffisait, avec `GET /patient/:id`, à apprendre qu'un patient est suivi
  // ailleurs sans jamais le suivre soi-même.
  followedElsewhere?: boolean
}

export type PatientWithTags = Patient & {
  pathwayTemplateTags: string[]
  // Couleur de chaque tag : celle du parcours du patient le mieux classé qui le porte.
  pathwayTagColors?: Record<string, string>
  // Paires de rendez-vous à venir qui se chevauchent.
  appointmentConflicts?: number
  // Prochain rendez-vous à venir, couleur du parcours associé.
  nextAppointment?: {
    id: string
    startDate: string
    thematic: string | null
    location: string | null
    color: string | null
  } | null
  // Valeurs des champs configurables du sous-dossier du service courant (texte long exclu).
  data?: FieldValues
  clinicalData?: FieldValues
  // Date d'entrée dans le service courant : vit sur `PatientServiceFile`
  // (`types/patientServiceFile.ts`), mais `GET /patient/with-tags` joint déjà le sous-dossier
  // filtré sur le service courant et l'aplatit sur la ligne (back, `patient.repository.ts`
  // #findAllWithTags). N'existe donc que sur cette liste, pas sur
  // `Patient` en général (création/édition, qui passent par `PatientServiceFileApi`).
  entryDate?: string
  exitDate?: string
  referringCaregiver?: string | null
}

export type EnrollmentIssue = {
  id: string
  pathwayName?: string | null
  pathwayTemplateID: string
  reason: string
  startDate: string
  createdAt: string
}

// Resultat d'une recherche d'identite existante avant creation : UNIQUEMENT l'identite (id,
// prenom, nom, date de naissance) — jamais le suivi, jamais un
// service, jamais un contenu de dossier. Volontairement un type distinct de `Patient`, qui porte
// bien plus de champs : rien n'encourage ici a en lire un que la reponse back ne rend pas.
export type PatientIdentityMatch = {
  id: string
  firstName: string
  lastName: string
  birthDate?: string | null
  // Faux : l'identité vient d'un autre service de l'établissement.
  inCurrentService: boolean
}

// `hasMore` : la recherche s'arrête à vingt résultats (back, `IDENTITY_SEARCH_LIMIT`) — sur une
// fonction dont le seul but
// est d'éviter les doublons, ne pas le dire ferait croire à tort qu'une identité n'existe pas.
// `hasMore` dit seulement qu'il y en a PLUS de vingt, jamais combien exactement.
export type PatientIdentitySearchResult = {
  results: PatientIdentityMatch[]
  hasMore: boolean
}

export type SearchPatientIdentityParams = {
  firstName?: string
  lastName?: string
  birthDate?: string
}

// Reponse du rattachement d'une identite existante au service courant (POST .../service-file) :
// voir `PatientServiceFileApi.attachExisting`.
export type AttachExistingPatientResult = {
  patientId: string
  alreadyFollowedHere: boolean
}

export type CreatePatientParams = Omit<Patient, 'id'>
export type UpdatePatientParams = Patient

export type TimeOfDay = 'ALL_DAY' | 'MORNING' | 'AFTERNOON'

export type PathwayEnrollment = {
  tag: string
  timeOfDay: TimeOfDay
  thematicID?: string
  subThematicID?: string
  type?: string
  transmissionNotes?: string
  convocationSent?: boolean
  duration?: number
  // Absente : date automatique (aujourd'hui, ou début du principal pour un optionnel).
  startDate?: string
}

export type EnrollPatientParams = {
  patientData: CreatePatientParams
  pathways: PathwayEnrollment[]
  optionalsWithinPrincipal?: boolean
  optionalsAllowGaps?: boolean
}

export type EnrollExistingPatientParams = {
  patientID: string
  pathways: PathwayEnrollment[]
  optionalsWithinPrincipal?: boolean
  optionalsAllowGaps?: boolean
}

export type EnrollmentPreview = {
  tag: string
  startDate: string | null
  from: string
  reason?: string
}

export type EnrollmentResult = {
  patient: Patient
  enrollments: {
    slotTemplate: { id: string; name?: string }
    appointments: {
      id?: string
      startDate?: string
      endDate?: string
      success: boolean
      error?: string
    }[]
  }[]
  failedEnrollments: {
    slotTemplate: { id: string; name?: string }
    reason: string
  }[]
}

export type PatientPathway = {
  pathwayID: string
  templateID: string | null
  templateName: string | null
  templateColor: string | null
  templateMainTag: string | null
  startDate: string
  priority: number | null
}
