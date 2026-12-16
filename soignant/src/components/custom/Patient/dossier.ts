// Les sections de la fiche patient, parcourues depuis le sommaire du panneau (maquette 47c).
// Portées par l'adresse (`?section=…`) : chaque section a son lien et le retour arrière marche.
export const SECTIONS_DU_DOSSIER = [
  { cle: 'overview', label: 'Aperçu général', clinique: false },
  { cle: 'information', label: 'Informations', clinique: false },
  { cle: 'planning', label: 'Planning', clinique: false },
  { cle: 'diagnostic', label: 'Diagnostic éducatif', clinique: false },
  { cle: 'objectifs', label: 'Objectifs', clinique: true },
  { cle: 'documents', label: 'Courriers', clinique: true },
  { cle: 'espace-patient', label: 'Espace patient', clinique: false },
] as const

export type SectionDuDossier = (typeof SECTIONS_DU_DOSSIER)[number]['cle']

// Les rubriques de l'Espace patient, dépliées sous son entrée.
export const RUBRIQUES_ESPACE = ['fiche', 'documents', 'activite'] as const
export type RubriqueEspace = (typeof RUBRIQUES_ESPACE)[number]

export type RechercheDuDossier = {
  section?: SectionDuDossier
  rubrique?: RubriqueEspace
  // Onglet des Informations (id de catégorie) ; absent ou disparu = le premier.
  categorie?: string
}

const parmi = <T extends string>(
  valeurs: readonly T[],
  v: unknown,
): T | undefined =>
  typeof v === 'string' && (valeurs as readonly string[]).includes(v)
    ? (v as T)
    : undefined

// Une adresse inconnue ou ancienne retombe sur l'aperçu, sans erreur.
export const lireRechercheDuDossier = (
  search: Record<string, unknown>,
): RechercheDuDossier => ({
  section: parmi(
    SECTIONS_DU_DOSSIER.map((s) => s.cle),
    search.section,
  ),
  rubrique: parmi(RUBRIQUES_ESPACE, search.rubrique),
  categorie:
    typeof search.categorie === 'string' ? search.categorie : undefined,
})
