import dayjs from 'dayjs'

import type { Competence, Education } from '../types/education.ts'
import type { Patient } from '../types/patient.ts'

const CHAMP = /\{\{\s*([a-z.]+)\s*\}\}/g

// Une date vide emporte le « le » qui l'annonce (« débute le  le programme ») ;
// tout autre champ inconnu ou vide reste à blanc, le soignant complète avant de générer.
export const fusionner = (body: string, valeurs: Record<string, string>) =>
  body
    .replace(/ le \{\{\s*([a-z.]+)\s*\}\}/g, (tout, cle: string) =>
      valeurs[cle] ? tout : '',
    )
    .replace(CHAMP, (_, cle: string) => valeurs[cle] ?? '')

export const champsDe = (body: string) =>
  [...body.matchAll(CHAMP)].map((m) => m[1])

const date = (d?: string | null) => (d ? dayjs(d).format('DD/MM/YYYY') : '')

const CIVILITE: Record<string, string> = { male: 'M.', female: 'Mme' }

// Accords du texte au genre du patient ; le masculin par défaut, comme les modèles livrés.
const ACCORDS = {
  female: { votre: 'Votre patiente', ne: 'née', il: 'Elle', lui: 'elle' },
  male: { votre: 'Votre patient', ne: 'né', il: 'Il', lui: 'lui' },
}

// Le destinataire principal et le médecin traitant, tels que le courrier les adresse.
export type Adresse = {
  nom: string
  qualite?: string | null
  adresse?: string | null
  rpps?: string | null
}

export const valeursDeFusion = ({
  patient,
  programme,
  debut,
  fin,
  seances,
  education,
  competences,
  signature,
  destinataire,
  medecin,
}: {
  destinataire?: Adresse | null
  medecin?: Adresse | null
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
  const accord = patient.gender === 'female' ? ACCORDS.female : ACCORDS.male
  return {
    'patient.civilite': CIVILITE[patient.gender ?? ''] ?? '',
    'patient.nom': `${patient.firstName} ${patient.lastName}`.trim(),
    'patient.naissance': date(patient.birthDate),
    'patient.ins': 'en attente',
    'patient.votre': accord.votre,
    'patient.ne': accord.ne,
    'patient.il': accord.il,
    'patient.lui': accord.lui,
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
    'destinataire.nom': destinataire?.nom ?? '',
    'destinataire.qualite': destinataire?.qualite ?? '',
    'destinataire.adresse': destinataire?.adresse ?? '',
    'medecin.nom': medecin?.nom ?? '',
    'medecin.rpps': medecin?.rpps ?? '',
    'medecin.adresse': medecin?.adresse ?? '',
    'soignant.signature': signature,
  }
}
