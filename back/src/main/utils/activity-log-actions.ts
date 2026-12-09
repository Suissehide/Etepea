// Actions écrites hors du bus d'événements par le script d'amorçage (qui peut se terminer avant une
// écriture « tire et oublie »). Nommées ici pour que le contrat de vocabulaire avec le front
// (access-log-vocabulaire.test.ts) les voie toutes.
export const SUPER_ADMIN_GRANTED = 'superAdmin.granted'
export const SUPER_ADMIN_REACTIVATED = 'superAdmin.reactivated'

export const ACTIVITY_LOG_SCRIPT_ACTIONS = [
  SUPER_ADMIN_GRANTED,
  SUPER_ADMIN_REACTIVATED,
] as const

export type ActivityLogScriptAction =
  (typeof ACTIVITY_LOG_SCRIPT_ACTIONS)[number]
