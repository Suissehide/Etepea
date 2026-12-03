import type { ReactNode } from 'react'

// Balisage des « Infos du service » : **gras**, *italique*, [texte](adresse), sauts de ligne.
// Rendu en éléments React, jamais en HTML : rien de ce qui est saisi ne s'exécute.

export const INFO_MAX_CARACTERES = 300

// Même calcul que le back (`serviceInfo.schema.ts`) : le texte lu, sans balisage ni adresses.
export const texteVisible = (texte: string) =>
  texte.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*/g, '')

const JETON = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)|\n/g
const ADRESSE_SURE = /^(https?:\/\/|mailto:|tel:)/i

export function TexteEnrichi({ texte }: { texte: string }) {
  const morceaux: ReactNode[] = []
  let fin = 0
  for (const m of texte.matchAll(JETON)) {
    const debut = m.index ?? 0
    if (debut > fin) {
      morceaux.push(texte.slice(fin, debut))
    }
    const [brut, gras, italique, libelle, adresse] = m
    if (gras !== undefined) {
      morceaux.push(<b key={debut}>{gras}</b>)
    } else if (italique !== undefined) {
      morceaux.push(<i key={debut}>{italique}</i>)
    } else if (libelle !== undefined && adresse !== undefined) {
      morceaux.push(
        ADRESSE_SURE.test(adresse) ? (
          <a
            key={debut}
            href={adresse}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline"
          >
            {libelle}
          </a>
        ) : (
          libelle
        ),
      )
    } else {
      morceaux.push(<br key={debut} />)
    }
    fin = debut + brut.length
  }
  morceaux.push(texte.slice(fin))
  return <>{morceaux}</>
}
