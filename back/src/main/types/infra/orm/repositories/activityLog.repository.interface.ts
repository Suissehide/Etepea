import type { PrimaTransactionClient } from '../client'

export type ActivityLogEntityRepo = {
  id: string
  establishmentId: string | null
  serviceId: string | null
  userID: string
  userFirstName: string | null
  userLastName: string | null
  action: string
  entityType: string
  entityID: string
  createdAt: Date
  restoredAt: Date | null
}

export type ActivityLogCreateEntityRepo = Omit<
  ActivityLogEntityRepo,
  'id' | 'createdAt' | 'establishmentId' | 'serviceId' | 'detail' | 'restoredAt'
> & {
  detail?: string | null
  restoreData?: Record<string, unknown>
}

export type ActivityLogFindManyParams = {
  page: number
  // Absente : 50, la taille historique de la page.
  pageSize?: number
  action?: string
  userID?: string
  // Recherche par nom (prenom ou nom recopies dans la ligne), mot par mot.
  user?: string
  from?: Date
  // Navigation par echelle (2026-09-28) : filtre facultatif sur un service, honore seulement
  // sous le contexte d'etablissement (voir `ActivityLogRepository.scopeFilter`).
  serviceId?: string
}

export type ActivityLogScopeFilters = {
  serviceId?: string
}

export type ActivityLogFindManyResult = {
  data: ActivityLogEntityRepo[]
  total: number
  page: number
  pageSize: number
}

// `GET /super-admin/access-log` (source=activite), sous superadmin : aucun `where` imposé.
// `sansEtablissement` vise les lignes du script d'amorçage et l'emporte sur `establishmentId`.
// `compte` : identifiant exact ou fragment de prénom/nom, évalué en base.
export type PlatformAccessLogFilters = {
  establishmentId?: string
  sansEtablissement?: boolean
  compte?: string
  action?: string
  page: number
  pageSize: number
}

// La route recopie `page`/`pageSize` ; `total` est le décompte hors page.
export type PlatformAccessLogPage = {
  data: ActivityLogEntityRepo[]
  total: number
}

export type PlanningDeletionRepo = {
  id: string
  entityType: string
  entityID: string
  restoreData: unknown
  restoredAt: Date | null
}

export interface ActivityLogRepositoryInterface {
  findPlanningDeletion: (id: string) => Promise<PlanningDeletionRepo | null>
  claimRestore: (id: string) => Promise<boolean>
  releaseRestore: (id: string) => Promise<void>
  // `client` optionnel : voir le commentaire sur
  // l'implémentation.
  create: (
    params: ActivityLogCreateEntityRepo,
    client?: PrimaTransactionClient,
  ) => Promise<{ id: string }>
  findMany: (
    params: ActivityLogFindManyParams,
  ) => Promise<ActivityLogFindManyResult>
  findAllPlatformWide: (
    filters: PlatformAccessLogFilters,
  ) => Promise<PlatformAccessLogPage>
  deleteOlderThan: (
    date: Date,
    filters?: ActivityLogScopeFilters,
  ) => Promise<number>
}
