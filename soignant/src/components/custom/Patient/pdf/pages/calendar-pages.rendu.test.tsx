// @vitest-environment node
import { Document, pdf } from '@react-pdf/renderer'
import dayjs from 'dayjs'
import isoWeek from 'dayjs/plugin/isoWeek'
import utc from 'dayjs/plugin/utc'
import { describe, expect, it } from 'vitest'

import type { Slot } from '../../../../../types/slot.ts'
import CalendarPages from './calendar-pages.pdf.tsx'

dayjs.extend(utc)
dayjs.extend(isoWeek)

type Noeud = { lines?: { string?: string }[]; children?: Noeud[] }
const lignesDe = (n: Noeud | undefined): string[] =>
  n
    ? [
        ...(n.lines ?? []).map((l) => l.string ?? ''),
        ...(n.children ?? []).flatMap(lignesDe),
      ]
    : []

const slot = (id: string, startDate: string, endDate: string) =>
  ({
    id,
    startDate,
    endDate,
    thematic: 'Atelier',
    appointments: [],
    soignants: [],
  }) as unknown as Slot

const rendre = async (hideTimeAxis: boolean) => {
  let miseEnPage: Noeud | undefined
  const flux = await pdf(
    <Document
      onRender={(p) => {
        miseEnPage = (p as unknown as { _INTERNAL__LAYOUT__DATA_?: Noeud })
          ._INTERNAL__LAYOUT__DATA_
      }}
    >
      <CalendarPages
        upcomingSlots={[
          slot('s1', '2026-05-11T09:00:00.000Z', '2026-05-11T12:00:00.000Z'),
        ]}
        hideTimeAxis={hideTimeAxis}
      />
    </Document>,
  ).toBuffer()
  await new Promise((resolve, reject) => {
    flux.on('end', resolve).on('error', reject).resume()
  })
  return lignesDe(miseEnPage).join(' ')
}

describe('CalendarPages, colonne des horaires', () => {
  it('affiche les heures pleines à gauche par défaut', async () => {
    expect(await rendre(false)).toContain('10:00')
  })

  it("masquée, ne garde que l'horaire du créneau", async () => {
    const texte = await rendre(true)
    expect(texte).not.toContain('10:00')
    expect(texte).toMatch(/09:00 – 12:00/)
    expect(texte).toContain('Semaine')
  })
})
