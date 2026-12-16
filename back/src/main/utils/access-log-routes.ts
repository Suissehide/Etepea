import type { AccessAction } from '../types/domain/patientAccessLog.domain.interface'

// Un dossier se reconnaît à la structure de l'URL, pas au nom du paramètre : un segment `/patient/`
// suivi d'un paramètre, quel qu'en soit le nom. Le nom a déjà dérivé (`:patientID`, `:patientId`).
const PATIENT_SEGMENT_RE = /(?:^|\/)patient\/:([A-Za-z0-9_]+)(?=\/|$)/

// Filet secondaire : `:patientId` hors segment `/patient/`.
const PATIENT_PARAM_RE = /:(patientId)(?![A-Za-z0-9_])/i

// Nom exact du paramètre qui désigne le dossier, ou `null`. Seule source pour les garde-fous et le
// crochet. Résidu : `/dossier/:id` échappe aux deux filets.
export const patientIdParamOf = (url: string): string | null =>
  PATIENT_SEGMENT_RE.exec(url)?.[1] ?? PATIENT_PARAM_RE.exec(url)?.[1] ?? null

// Lectures qui désignent un dossier : toute route GET de ce type doit figurer dans l'une des deux
// listes, et toute entrée doit correspondre à une route réelle, sinon le serveur refuse de démarrer.
// Les écritures sont déjà tracées par `ActivityLog`.
export const LOGGED_PATIENT_ROUTES: Record<string, AccessAction> = {
  '/e/:establishmentId/s/:serviceId/patient/:patientID': 'dossier.ouvert',
  '/e/:establishmentId/s/:serviceId/patient/:patientID/service-file':
    'sousDossier.ouvert',
  // Contenu clinique d'un patient nommé, onglet chargé à la demande : consultation distincte.
  '/e/:establishmentId/s/:serviceId/patient/:patientId/diagnostic':
    'sousDossier.ouvert',
  '/e/:establishmentId/s/:serviceId/patient/:patientId/diagnostic/:diagnosticId':
    'sousDossier.ouvert',
  // La réponse porte `patientId` et un motif libre qui peut en dire long.
  '/e/:establishmentId/s/:serviceId/patient/:patientID/enrollment-issue':
    'echecsInscription.consultes',
  '/e/:establishmentId/s/:serviceId/patient/:patientID/bilan': 'bilan.exporte',
  '/e/:establishmentId/s/:serviceId/patient/:patientID/letter':
    'sousDossier.ouvert',
  // Les médecins d'un patient nommé (et le médecin traitant) : un élément du dossier.
  '/e/:establishmentId/s/:serviceId/patient/:patientID/correspondent':
    'sousDossier.ouvert',
  // Le PDF remis au patient, relu par l'équipe : c'est un contenu du dossier.
  '/e/:establishmentId/s/:serviceId/patient-portal/:patientID/documents/:documentId/file':
    'sousDossier.ouvert',
}

// Chaque exemption porte sa raison : le défaut est de journaliser.
export const EXEMPTED_PATIENT_ROUTES: Record<string, string> = {
  '/e/:establishmentId/s/:serviceId/patient-portal/:patientID':
    "etat de l'acces a l'espace patient (dates, journal de connexion, titres des documents remis) : ni identite ni contenu du dossier",
  '/e/:establishmentId/s/:serviceId/patient/:patientID/pathways':
    "appelee par l'ecran du dossier en meme temps que l'ouverture : la journaliser doublerait chaque ligne sans rien apprendre",
  '/e/:establishmentId/s/:serviceId/patient/:patientID/pathway/:pathwayID/appointments-count':
    'rend un nombre, aucune identite, aucun contenu',
  // Lit le journal d'un dossier sans rendre l'identité ni le contenu du patient ; journaliser cette
  // lecture noierait les accès de soin sous les accès d'audit.
  '/e/:establishmentId/s/:serviceId/patient/:patientID/acces':
    "lit le journal des consultations d'un dossier, n'en constitue pas une : aucune identite DE PATIENT ni contenu clinique rendus (l'auteur de l'acces, oui) — et la journaliser ferait grossir le journal a chaque consultation de lui-meme",
}

// Routes autorisées à vivre hors du préfixe de tenant (`assertPatientRouteUnderTenant`) : elles
// filtrent une table d'audit par patient sans lire le dossier. URL exacte, une entrée morte bloque
// le démarrage. Ne jamais renommer un paramètre pour sortir du filet.
export const EXEMPTED_ADMIN_PATIENT_ROUTES: Record<string, string> = {
  '/e/:establishmentId/admin/patients/:patientID/acces':
    "filtre le journal des consultations par l'identifiant de patient de l'URL, ne lit jamais le dossier lui-meme : aucune identite DE PATIENT ni contenu clinique rendus (voir patientAccessLogsResponseSchema)",
}

// Ce qu'il faut journaliser pour une URL déclarée (`routeOptions.url`), ou `null`.
export const plannedPatientAccess = (
  url: string | undefined,
  params: Record<string, string | undefined>,
): { action: AccessAction; patientId: string } | null => {
  if (url === undefined) {
    return null
  }
  const action = LOGGED_PATIENT_ROUTES[url]
  if (action === undefined) {
    return null
  }
  const paramName = patientIdParamOf(url)
  const patientId = paramName === null ? undefined : params[paramName]
  if (typeof patientId !== 'string' || patientId === '') {
    return null
  }
  return { action, patientId }
}

// L'export n'a aucun paramètre de patient : dispositif dédié, une seule ligne avec le nombre de
// dossiers rendus.
export const PATIENT_EXPORT_ROUTE_URL =
  '/e/:establishmentId/s/:serviceId/patient/export'

export type PatientExportQuery = {
  search?: string
  pathwayTemplateTags?: string | string[]
}

// Critères de l'export tels qu'appliqués, jamais le résultat. Étiquettes normalisées en tableau comme
// dans le handler, pour journaliser ce qui a réellement filtré.
export const buildPatientExportFilters = (
  query: PatientExportQuery,
): string => {
  const tags = query.pathwayTemplateTags
  return JSON.stringify({
    search: query.search,
    pathwayTemplateTags:
      tags === undefined ? undefined : Array.isArray(tags) ? tags : [tags],
  })
}

export type PlannedPatientExportAccess = {
  action: 'export'
  exportCount: number
  exportFilters: string
}

// `exportCount` vient du handler, seul à le connaître ; absent, c'est un bug d'assemblage.
export const plannedPatientExportAccess = (
  url: string | undefined,
  query: PatientExportQuery | undefined,
  exportCount: number | undefined,
): PlannedPatientExportAccess | null => {
  if (url !== PATIENT_EXPORT_ROUTE_URL || exportCount === undefined) {
    return null
  }
  return {
    action: 'export',
    exportCount,
    exportFilters: buildPatientExportFilters(query ?? {}),
  }
}
