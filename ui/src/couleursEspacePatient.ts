import { darkenHex, tintOnWhite } from './color'

// Teintes de l'espace patient : une clé (anciens réglages) ou un #rrggbb libre ; `null` garde le bleu Etepea.
export const COULEURS_ESPACE_PATIENT = {
  bleu: {
    nom: 'Bleu',
    principale: '#2563eb',
    foncee: '#1147bb',
    claire: '#7ca2f3',
  },
  sarcelle: {
    nom: 'Sarcelle',
    principale: '#0f766e',
    foncee: '#0b544e',
    claire: '#5eb3ab',
  },
  vert: {
    nom: 'Vert',
    principale: '#15803d',
    foncee: '#0f5c2c',
    claire: '#6cc08a',
  },
  violet: {
    nom: 'Violet',
    principale: '#7c3aed',
    foncee: '#5b21b6',
    claire: '#b69af5',
  },
  framboise: {
    nom: 'Framboise',
    principale: '#be123c',
    foncee: '#8c0d2c',
    claire: '#e47a94',
  },
  ambre: {
    nom: 'Ambre',
    principale: '#b45309',
    foncee: '#843c06',
    claire: '#e0a066',
  },
} as const

export type CouleurEspacePatient = keyof typeof COULEURS_ESPACE_PATIENT

export const couleurEspacePatient = (cle: string | null | undefined) =>
  cle && /^#[0-9a-f]{6}$/i.test(cle)
    ? {
        principale: cle,
        foncee: darkenHex(cle, 0.25),
        claire: tintOnWhite(cle, 0.6),
      }
    : COULEURS_ESPACE_PATIENT[
        (cle && cle in COULEURS_ESPACE_PATIENT
          ? cle
          : 'bleu') as CouleurEspacePatient
      ]

// Contraste WCAG entre deux couleurs #rrggbb (1 à 21).
const luminance = (hex: string) => {
  const canal = (i: number) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.039_28 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5)
}
export const contraste = (a: string, b: string) => {
  const [clair, sombre] = [luminance(a), luminance(b)].sort(
    (x, y) => y - x,
  ) as [number, number]
  return (clair + 0.05) / (sombre + 0.05)
}

// Les variables de thème à surcharger pour appliquer la couleur choisie. Les `--color-*` aussi :
// déclarées sur :root, elles y sont déjà résolues, et un aperçu posé plus bas ne changerait rien.
export const variablesEspacePatient = (cle: string | null | undefined) => {
  const c = couleurEspacePatient(cle)
  return {
    '--primary': c.principale,
    '--primary-dark': c.foncee,
    '--primary-light': c.claire,
    '--color-primary': c.principale,
    '--color-primary-dark': c.foncee,
    '--color-primary-light': c.claire,
  } as Record<string, string>
}
