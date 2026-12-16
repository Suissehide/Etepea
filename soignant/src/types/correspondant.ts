// Correspondant du carnet du service (médecin, spécialiste, paramédical).
export type Correspondant = {
  id: string
  name: string
  specialty: string | null
  rpps: string | null
  address: string | null
  phone: string | null
  mssante: string | null
  archivedAt: string | null
  patientCount: number
}

export type EcritureCorrespondant = Partial<
  Pick<
    Correspondant,
    'name' | 'specialty' | 'rpps' | 'address' | 'phone' | 'mssante'
  >
> & { archived?: boolean }

export type PatientDuCorrespondant = {
  patientId: string
  firstName: string
  lastName: string
  role: string | null
  isTreatingPhysician: boolean
}

// Lien entre un dossier et un correspondant : son rôle pour ce patient.
export type CorrespondantDuDossier = {
  id: string
  correspondentId: string
  role: string | null
  isTreatingPhysician: boolean
  correspondent: Omit<Correspondant, 'patientCount'>
}
