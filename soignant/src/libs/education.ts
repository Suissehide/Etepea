import type { Education } from '../types/education.ts'
import type { Slot } from '../types/slot.ts'

export const educationDe = (brut?: Partial<Education>): Education => ({
  evaluations: brut?.evaluations ?? {},
  objectifs: brut?.objectifs ?? [],
  suiteProposee: brut?.suiteProposee ?? null,
})

export type Seances = { suivies: number; prevues: number }

// Présence pointée « Oui » (status 'yes') ; rien n'est calculé sur l'état de santé.
export const seancesParThematique = (
  slots: Slot[],
  patientId: string,
): Map<string, Seances> => {
  const parThematique = new Map<string, Seances>()
  for (const slot of slots) {
    const cle = slot.thematicId ?? ''
    for (const rdv of slot.appointments ?? []) {
      const ap = rdv.appointmentPatients?.find(
        (p) => p.patient?.id === patientId,
      )
      if (!ap) {
        continue
      }
      const s = parThematique.get(cle) ?? { suivies: 0, prevues: 0 }
      s.prevues += 1
      if (ap.status === 'yes') {
        s.suivies += 1
      }
      parThematique.set(cle, s)
    }
  }
  return parThematique
}

// La première séance du patient : début de son programme, dans l'identité du document.
export const premiereSeance = (
  slots: Slot[],
  patientId: string,
): string | null =>
  slots
    .filter((slot) =>
      slot.appointments?.some((rdv) =>
        rdv.appointmentPatients?.some((ap) => ap.patient?.id === patientId),
      ),
    )
    .map((slot) => slot.startDate)
    .sort()[0] ?? null
