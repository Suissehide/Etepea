// Anciennes clés de couleur de l'espace patient, encore lues ; un #rrggbb libre est aussi accepté.
// Les teintes vivent dans @etepea/ui/couleursEspacePatient.
export const PORTAL_COLORS = [
  'bleu',
  'sarcelle',
  'vert',
  'violet',
  'framboise',
  'ambre',
] as const
export type PortalColor = (typeof PORTAL_COLORS)[number]

// Destinataire « soignants de la séance » d'une absence annoncée ; les autres sont des rôles.
export const NOTIFY_SESSION = 'SESSION'

// Ce qu'un proche voit ou fait dans l'espace du patient (MDS-91).
export const CAREGIVER_SCOPES = ['agenda', 'documents', 'absence'] as const
export type CaregiverScope = (typeof CAREGIVER_SCOPES)[number]
// Au-delà, le patient retire un proche avant d'en inviter un autre.
export const MAX_CAREGIVERS = 5
