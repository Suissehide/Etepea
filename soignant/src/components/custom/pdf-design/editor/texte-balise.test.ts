import { describe, expect, it } from 'vitest'

import type { PdfTextRun } from '../../../../types/pdfDesign.ts'
import { versRuns, versTexte } from './texte-balise.ts'

const sansId = (runs: PdfTextRun[]) => runs.map(({ id: _, ...r }) => r)

describe('texte balise', () => {
  it('lit gras, italique et donnees', () => {
    expect(
      sansId(versRuns('Tel **05 57** *[Nom du patient]*\nfin', [])),
    ).toEqual([
      { text: 'Tel ', bold: false, italic: false },
      { text: '05 57', bold: true, italic: false },
      { text: ' ', bold: false, italic: false },
      { field: 'patient.name', bold: false, italic: true },
      { text: '\nfin', bold: false, italic: false },
    ])
  })

  it('fait l aller-retour sans perte', () => {
    const runs: PdfTextRun[] = [
      { id: 'a', text: 'Debut ', bold: true, italic: false },
      { id: 'b', text: 'suite', bold: true, italic: true },
      { id: 'c', field: 'service.name', bold: false, italic: false },
    ]
    expect(versRuns(versTexte(runs), runs)).toEqual(runs)
  })

  it('garde au moins un run', () => {
    expect(sansId(versRuns('', []))).toEqual([
      { text: '', bold: false, italic: false },
    ])
  })
})
