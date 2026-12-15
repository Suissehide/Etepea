// Champs de fusion des courriers types ; les modèles livrés sont dans back/src/main/utils/courriers-par-defaut.ts.
export const CHAMPS_DE_FUSION: {
  groupe: string
  champs: { cle: string; label: string }[]
}[] = [
  {
    groupe: 'Patient',
    champs: [
      { cle: 'patient.civilite', label: 'civilité' },
      { cle: 'patient.nom', label: 'nom' },
      { cle: 'patient.naissance', label: 'naissance' },
      { cle: 'patient.ins', label: 'INS' },
    ],
  },
  {
    groupe: 'Programme',
    champs: [
      { cle: 'programme.nom', label: 'nom' },
      { cle: 'programme.debut', label: 'début' },
      { cle: 'programme.fin', label: 'fin' },
      { cle: 'seances.suivies', label: 'séances suivies' },
      { cle: 'seances.prevues', label: 'séances prévues' },
    ],
  },
  {
    groupe: 'Éducatif',
    champs: [
      { cle: 'education.objectifs', label: 'objectifs négociés' },
      { cle: 'education.competences', label: 'compétences acquises' },
      { cle: 'education.suite', label: 'suite proposée' },
    ],
  },
  {
    groupe: 'Médecin traitant',
    champs: [
      { cle: 'medecin.nom', label: 'nom' },
      { cle: 'medecin.rpps', label: 'RPPS' },
      { cle: 'medecin.adresse', label: 'adresse' },
    ],
  },
  {
    groupe: 'Soignant',
    champs: [{ cle: 'soignant.signature', label: 'signature' }],
  },
]

export const LIBELLE_CHAMP: Record<string, string> = Object.fromEntries(
  CHAMPS_DE_FUSION.flatMap((g) =>
    g.champs.map((c) => [c.cle, `${g.groupe} · ${c.label}`]),
  ),
)
