import dayjs from 'dayjs'

import type { Competence, Education } from '../types/education.ts'
import type { Patient } from '../types/patient.ts'

const CHAMP = /\{\{\s*([a-z.]+)\s*\}\}/g

// Champ inconnu ou vide : laissé à blanc, le soignant complète avant de générer.
export const fusionner = (body: string, valeurs: Record<string, string>) =>
  body.replace(CHAMP, (_, cle: string) => valeurs[cle] ?? '')

export const champsDe = (body: string) =>
  [...body.matchAll(CHAMP)].map((m) => m[1])

const date = (d?: string | null) => (d ? dayjs(d).format('DD/MM/YYYY') : '')

const CIVILITE: Record<string, string> = { male: 'M.', female: 'Mme' }

export const valeursDeFusion = ({
  patient,
  programme,
  debut,
  fin,
  seances,
  education,
  competences,
  signature,
}: {
  patient: Patient
  programme: string
  debut?: string | null
  fin?: string | null
  seances: { suivies: number; prevues: number }
  education: Education
  competences: Competence[]
  signature: string
}): Record<string, string> => {
  const acquises = competences
    .filter((c) => {
      const e = education.evaluations[c.id]
      return (e?.fin ?? e?.en_cours)?.niveau === 'acquis'
    })
    .map((c) => c.label.charAt(0).toLowerCase() + c.label.slice(1))
  return {
    'patient.civilite': CIVILITE[patient.gender ?? ''] ?? '',
    'patient.nom': `${patient.firstName} ${patient.lastName}`.trim(),
    'patient.naissance': date(patient.birthDate),
    'patient.ins': 'en attente',
    'programme.nom': programme,
    'programme.debut': date(debut),
    'programme.fin': date(fin),
    'seances.suivies': String(seances.suivies),
    'seances.prevues': String(seances.prevues),
    'education.objectifs': education.objectifs
      .map(
        (o) =>
          `– ${o.texte.replace(/^«\s*|\s*»$/g, '')}${o.statut === 'atteint' ? ' (atteint)' : ''}`,
      )
      .join('\n'),
    'education.competences': acquises.join(', '),
    'education.suite': education.suiteProposee ?? '',
    'medecin.nom': patient.treatingPhysicianName ?? '',
    'medecin.rpps': patient.treatingPhysicianRpps ?? '',
    'medecin.adresse': patient.treatingPhysicianAddress ?? '',
    'soignant.signature': signature,
  }
}
