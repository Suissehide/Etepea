import { describe, expect, it } from 'vitest'

import type { Patient } from '../types/patient.ts'
import { champsDe, fusionner, valeursDeFusion } from './courrier.ts'

describe('fusionner', () => {
  it('remplace les champs connus et blanchit les inconnus', () => {
    expect(
      fusionner('Cher {{medecin.nom}}, {{ patient.nom }} {{x.y}}.', {
        'medecin.nom': 'Dr Martin',
        'patient.nom': 'Paul Test',
      }),
    ).toBe('Cher Dr Martin, Paul Test .')
  })

  it('liste les champs du modèle', () => {
    expect(champsDe('{{a.b}} et {{c.d}}')).toEqual(['a.b', 'c.d'])
  })
})

const base = {
  programme: 'Réadaptation cardiaque',
  seances: { suivies: 3, prevues: 4 },
  education: { evaluations: {}, objectifs: [], suiteProposee: '' },
  competences: [],
  signature: 'Léo Couffinhal',
} as unknown as Omit<Parameters<typeof valeursDeFusion>[0], 'patient'>

const patient = (gender: string) =>
  ({
    id: 'p',
    firstName: 'Sabrina',
    lastName: 'BERNADET',
    gender,
    birthDate: '1983-04-21',
  }) as Patient

describe('courriers types', () => {
  it('accorde le texte au genre du patient', () => {
    const v = valeursDeFusion({ ...base, patient: patient('female') })
    expect(
      fusionner(
        '{{patient.votre}} {{patient.civilite}} {{patient.nom}}, {{patient.ne}} le {{patient.naissance}}. {{patient.il}} a suivi, avec {{patient.lui}}.',
        v,
      ),
    ).toBe(
      'Votre patiente Mme Sabrina BERNADET, née le 21/04/1983. Elle a suivi, avec elle.',
    )
    const m = valeursDeFusion({ ...base, patient: patient('male') })
    expect(fusionner('{{patient.votre}}, {{patient.ne}}', m)).toBe(
      'Votre patient, né',
    )
  })

  it("retire le « le » d'une date manquante", () => {
    const v = valeursDeFusion({ ...base, patient: patient('male') })
    expect(
      fusionner(
        'débute le {{programme.debut}} le programme {{programme.nom}}.',
        v,
      ),
    ).toBe('débute le programme Réadaptation cardiaque.')
    const avec = valeursDeFusion({
      ...base,
      patient: patient('male'),
      debut: '2026-11-02',
    })
    expect(fusionner('de notre service le {{programme.debut}}.', avec)).toBe(
      'de notre service le 02/11/2026.',
    )
  })

  it('remplit le destinataire et le médecin traitant', () => {
    const v = valeursDeFusion({
      ...base,
      patient: patient('male'),
      destinataire: {
        nom: 'Dr Paul Lagarde',
        qualite: 'Cardiologue',
        adresse: 'Clinique Saint-Augustin',
      },
      medecin: { nom: 'Dr Hélène Marty', rpps: '10003456789' },
    })
    expect(
      fusionner(
        '{{destinataire.nom}} ({{destinataire.qualite}}) · {{medecin.nom}} {{medecin.rpps}}',
        v,
      ),
    ).toBe('Dr Paul Lagarde (Cardiologue) · Dr Hélène Marty 10003456789')
  })
})
