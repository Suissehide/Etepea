import type { ReactNode } from 'react'

// Balisage des « Infos du service » : **gras**, *italique*, [texte](adresse), {rouge:texte}, sauts de ligne.
// Rendu en éléments React, jamais en HTML : rien de ce qui est saisi ne s'exécute.

export const INFO_MAX_CARACTERES = 300

// Palette fermée : la couleur saisie n'est qu'un nom, jamais une valeur CSS.
export const COULEURS = {
  rouge: 'text-red-600',
  orange: 'text-orange-600',
  vert: 'text-emerald-600',
  bleu: 'text-blue-600',
  violet: 'text-violet-600',
} as const
export type Couleur = keyof typeof COULEURS

// Même calcul que le back (`serviceInfo.schema.ts`) : le texte lu, sans balisage ni adresses.
export const texteVisible = (texte: string) =>
  texte
    .replace(/\{(?:rouge|orange|vert|bleu|violet):([^}]*)\}/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*/g, '')

const JETON =
  /\{(rouge|orange|vert|bleu|violet):([^}]+)\}|\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)|\n/g
const ADRESSE_SURE = /^(https?:\/\/|mailto:|tel:)/i

function jeton(m: RegExpMatchArray, cle: number): ReactNode {
  const [, couleur, colore, gras, italique, libelle, adresse] = m
  if (couleur !== undefined && colore !== undefined) {
    return (
      <span key={cle} className={COULEURS[couleur as Couleur]}>
        <TexteEnrichi texte={colore} />
      </span>
    )
  }
  if (gras !== undefined) {
    return <b key={cle}>{gras}</b>
  }
  if (italique !== undefined) {
    return <i key={cle}>{italique}</i>
  }
  if (libelle !== undefined && adresse !== undefined) {
    return ADRESSE_SURE.test(adresse) ? (
      <a
        key={cle}
        href={adresse}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary underline"
      >
        {libelle}
      </a>
    ) : (
      libelle
    )
  }
  return <br key={cle} />
}

export function TexteEnrichi({ texte }: { texte: string }) {
  const morceaux: ReactNode[] = []
  let fin = 0
  for (const m of texte.matchAll(JETON)) {
    const debut = m.index ?? 0
    if (debut > fin) {
      morceaux.push(texte.slice(fin, debut))
    }
    morceaux.push(jeton(m, debut))
    fin = debut + m[0].length
  }
  morceaux.push(texte.slice(fin))
  return <>{morceaux}</>
}
