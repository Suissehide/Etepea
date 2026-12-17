import type { ReactNode } from 'react'

// Balisage des « Infos du service » : **gras**, *italique*, [texte](adresse), {#dc2626:texte}, sauts de ligne.
// Rendu en éléments React, jamais en HTML : rien de ce qui est saisi ne s'exécute.

export const INFO_MAX_CARACTERES = 300
export const TITRE_MAX_CARACTERES = 80

// Une couleur n'est acceptée qu'en hexadécimal à six chiffres : jamais une valeur CSS libre.
// Même calcul que le back (`serviceInfo.schema.ts`) : le texte lu, sans balisage ni adresses.
export const texteVisible = (texte: string) =>
  texte
    .replace(/\{#[0-9a-fA-F]{6}:([^}]*)\}/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*/g, '')

// Dans le gras et l'italique, une couleur compte d'un bloc : *{#2563eb:**a**}* reste italique.
const COULEUR = String.raw`\{#[0-9a-fA-F]{6}:[^}]+\}`
const JETON = new RegExp(
  String.raw`\{(#[0-9a-fA-F]{6}):([^}]+)\}|\*\*((?:${COULEUR}|.)+?)\*\*|\*((?:${COULEUR}|[^*\n])+?)\*|\[([^\]]+)\]\(([^)\s]+)\)|\n`,
  'g',
)
const ADRESSE_SURE = /^(https?:\/\/|mailto:|tel:)/i

function jeton(m: RegExpMatchArray, cle: number): ReactNode {
  const [, couleur, colore, gras, italique, libelle, adresse] = m
  if (couleur !== undefined && colore !== undefined) {
    return (
      <span key={cle} style={{ color: couleur }}>
        <TexteEnrichi texte={colore} />
      </span>
    )
  }
  if (gras !== undefined) {
    return (
      <b key={cle}>
        <TexteEnrichi texte={gras} />
      </b>
    )
  }
  if (italique !== undefined) {
    return (
      <i key={cle}>
        <TexteEnrichi texte={italique} />
      </i>
    )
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
