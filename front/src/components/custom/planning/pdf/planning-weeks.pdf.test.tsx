// @vitest-environment node
import { renderToBuffer } from '@react-pdf/renderer'
import dayjs from 'dayjs'
import isoWeek from 'dayjs/plugin/isoWeek'
import utc from 'dayjs/plugin/utc'
import { expect, it } from 'vitest'

import { buildPlanningWeeks, splitLongSlots } from './planning-pdf.utils.ts'
import PlanningWeeksPDF from './planning-weeks.pdf.tsx'

dayjs.extend(utc)
dayjs.extend(isoWeek)

const slot = {
  id: 'a',
  startDate: '2026-11-10T08:00:00.000Z',
  endDate: '2026-11-10T10:00:00.000Z',
  thematic: 'Gym',
  pathway: null,
  soignants: [],
  location: null,
} as never

it('garde les créneaux d’une semaine interdite sur sa page', async () => {
  const weeks = buildPlanningWeeks([slot], dayjs.utc('2026-11-09'), 1, [
    '2026-11-09',
  ])
  const pdf = (await renderToBuffer(<PlanningWeeksPDF weeks={weeks} />))
    .toString('latin1')
    .match(/\/Type \/Page\b/g)
  expect(pdf).toHaveLength(1)
})

it('titre « Semaine bonus » une semaine interdite qui a des créneaux', () => {
  const forbidden = ['2026-11-09', '2026-11-16']
  const [withSlots, empty] = buildPlanningWeeks(
    [slot],
    dayjs.utc('2026-11-09'),
    2,
    forbidden,
  )
  expect(withSlots.weekLabel).toBe('bonus')
  expect(empty.weekLabel).toBe('47')
})

// Maquette 34g : un créneau long chevauché garde une barre à ses heures et pose son étiquette
// dans le plus long creux de sa durée ; sans chevauchement ni creux, il reste dans la grille.
const creneau = (id: string, start: string, end: string) =>
  ({
    id,
    startDate: `2027-01-04T${start}:00.000Z`,
    endDate: `2027-01-04T${end}:00.000Z`,
    thematic: id,
    pathway: null,
    soignants: [],
    location: null,
  }) as never

it('sort un créneau long chevauché et pose son étiquette dans le creux de midi', () => {
  const { rest, longSlots } = splitLongSlots([
    creneau('cuisine', '10:00', '14:45'),
    creneau('matin', '10:00', '12:15'),
    creneau('apresmidi', '13:45', '15:30'),
  ])
  expect(rest.map((s: { id: string }) => s.id)).toEqual(['matin', 'apresmidi'])
  expect(longSlots).toHaveLength(1)
  expect(longSlots[0]).toMatchObject({
    start: 600,
    end: 885,
    labelStart: 735,
    labelEnd: 825,
    strip: 0,
  })
})

it('laisse en place un créneau long que rien ne chevauche, ou sans creux assez long', () => {
  expect(
    splitLongSlots([creneau('seul', '09:00', '12:00')]).longSlots,
  ).toHaveLength(0)
  expect(
    splitLongSlots([
      creneau('long', '09:00', '12:00'),
      creneau('a', '09:00', '10:30'),
      creneau('b', '10:00', '12:00'),
    ]).longSlots,
  ).toHaveLength(0)
})

it('sans l’option, aucun créneau ne quitte la grille', () => {
  const [semaine] = buildPlanningWeeks(
    [
      creneau('cuisine', '10:00', '14:45'),
      creneau('matin', '10:00', '12:15'),
      creneau('apresmidi', '13:45', '15:30'),
    ],
    dayjs.utc('2027-01-04'),
    1,
    [],
    null,
    { longSlotsInGaps: false },
  )
  expect(semaine.longSlots[0]).toHaveLength(0)
  expect(semaine.days[0]).toHaveLength(3)
})

it('rend une page avec un créneau long sorti de la grille', async () => {
  const weeks = buildPlanningWeeks(
    [
      creneau('cuisine', '10:00', '14:45'),
      creneau('matin', '10:00', '12:15'),
      creneau('apresmidi', '13:45', '15:30'),
    ],
    dayjs.utc('2027-01-04'),
    1,
  )
  expect(weeks[0].longSlots[0]).toHaveLength(1)
  const pages = (await renderToBuffer(<PlanningWeeksPDF weeks={weeks} />))
    .toString('latin1')
    .match(/\/Type \/Page\b/g)
  expect(pages).toHaveLength(1)
})
