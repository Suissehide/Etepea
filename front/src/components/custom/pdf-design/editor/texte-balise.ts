import type { PdfFieldKey, PdfTextRun } from '../../../../types/pdfDesign.ts'
import { LIBELLES_DONNEES } from '../fields.ts'

// Les runs ecrits comme on les tape : **gras**, *italique*, [Nom du patient] pour une donnee.

const CLE_PAR_LIBELLE = new Map(
  Object.entries(LIBELLES_DONNEES).map(([cle, libelle]) => [
    libelle,
    cle as PdfFieldKey,
  ]),
)
const DONNEE = new RegExp(
  `\\[(${[...CLE_PAR_LIBELLE.keys()].map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\]`,
  'g',
)
const STYLE = /(\*{1,3})([^*](?:[\s\S]*?[^*])?)\1/g

export const balise = (cle: PdfFieldKey) => `[${LIBELLES_DONNEES[cle]}]`

export const versTexte = (runs: PdfTextRun[]) =>
  runs
    .map((run) => {
      const brut = 'field' in run ? balise(run.field) : run.text
      if (!brut) {
        return ''
      }
      const etoiles = (run.bold ? '**' : '') + (run.italic ? '*' : '')
      return `${etoiles}${brut}${etoiles}`
    })
    .join('')

type SansId<T> = T extends unknown ? Omit<T, 'id'> : never
type RunSansId = SansId<PdfTextRun>

const decouperDonnees = (texte: string, bold: boolean, italic: boolean) => {
  const runs: RunSansId[] = []
  let depuis = 0
  for (const m of texte.matchAll(DONNEE)) {
    if (m.index > depuis) {
      runs.push({ text: texte.slice(depuis, m.index), bold, italic })
    }
    runs.push({ field: CLE_PAR_LIBELLE.get(m[1]) as PdfFieldKey, bold, italic })
    depuis = m.index + m[0].length
  }
  if (depuis < texte.length) {
    runs.push({ text: texte.slice(depuis), bold, italic })
  }
  return runs
}

// `anciens` garde les ids rang a rang : la cle de rendu ne change pas a chaque frappe.
export const versRuns = (
  texte: string,
  anciens: PdfTextRun[],
): PdfTextRun[] => {
  const runs: RunSansId[] = []
  let depuis = 0
  for (const m of texte.matchAll(STYLE)) {
    runs.push(...decouperDonnees(texte.slice(depuis, m.index), false, false))
    const n = m[1].length
    runs.push(...decouperDonnees(m[2], n >= 2, n !== 2))
    depuis = m.index + m[0].length
  }
  runs.push(...decouperDonnees(texte.slice(depuis), false, false))

  // Le schema exige au moins un run.
  if (!runs.length) {
    runs.push({ text: '', bold: false, italic: false })
  }
  return runs.map(
    (run, i) =>
      ({ ...run, id: anciens[i]?.id ?? crypto.randomUUID() }) as PdfTextRun,
  )
}
