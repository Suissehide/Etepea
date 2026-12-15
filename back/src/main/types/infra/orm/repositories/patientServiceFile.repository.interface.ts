import type {
  PatientServiceFile,
  Prisma,
} from '../../../../../generated/client'

export type PatientServiceFileEntityRepo = PatientServiceFile

// Dérivé de Prisma : le dépôt pose lui-même patient, service et établissement.
export type PatientServiceFileUpsertEntityRepo = Omit<
  Prisma.PatientServiceFileUncheckedCreateInput,
  | 'id'
  | 'patientId'
  | 'serviceId'
  | 'establishmentId'
  | 'createdAt'
  | 'diagnostics'
  | 'enrollmentIssues'
  | 'documents'
  | 'data'
  | 'clinicalData'
  | 'education'
>

// Avant de désactiver un service : patients suivis ici, et ceux qui deviendraient invisibles faute
// d'autre service actif. Deux nombres. Pas un miroir d'`estSuiviAilleurs`, voir l'implémentation.
export type PatientServiceFileDeactivationImpactRepo = {
  suivisIci: number
  suivisNullePartAilleurs: number
}

export interface PatientServiceFileRepositoryInterface {
  findByPatient: (
    patientId: string,
  ) => Promise<PatientServiceFileEntityRepo | null>
  upsert: (
    patientId: string,
    params: PatientServiceFileUpsertEntityRepo,
  ) => Promise<PatientServiceFileEntityRepo>
  // N'ecrit que si `data` et `clinicalData` valent encore `expected` ; false sinon.
  writeValues: (
    patientId: string,
    expected: { data: Prisma.JsonValue; clinicalData: Prisma.JsonValue },
    next: { data: Prisma.JsonObject; clinicalData: Prisma.JsonObject },
  ) => Promise<boolean>
  // Cree le sous-dossier s'il n'existe pas encore, sans toucher a ses colonnes s'il existe deja.
  // Voir PatientServiceFileDomain.ensureExists pour qui l'appelle et pourquoi.
  ensureExists: (patientId: string) => Promise<void>
  // Booléen : un sous-dossier dans un autre service, actif ou non.
  estSuiviAilleurs: (patientId: string) => Promise<boolean>
  // Depuis l'administration d'établissement : service et établissement fournis par l'appelant, qui les
  // a vérifiés.
  impactDesactivation: (
    serviceId: string,
    establishmentId: string,
  ) => Promise<PatientServiceFileDeactivationImpactRepo>
}
