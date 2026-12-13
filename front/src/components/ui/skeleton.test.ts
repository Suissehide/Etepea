import { describe, expect, it } from 'vitest'

import { dispositionDe } from './skeleton.tsx'

const S = '/e/E/s/S'
const panneau = (chemin: string) => {
  const d = dispositionDe(chemin)
  return d === 'connexion' ? d : d.panneau
}

describe('squelette choisi selon le chemin visé', () => {
  it.each([
    ['/auth', 'connexion'],
    ['/', 'calendrier'],
    [S, 'calendrier'],
    [`${S}/agenda`, 'calendrier'],
    [`${S}/dashboard`, 'calendrier'],
    [`${S}/planning`, 'planning'],
    [`${S}/patient`, 'actions'],
    [`${S}/patient/p1`, 'actions'],
    [`${S}/suivi`, 'actions'],
    [`${S}/activite`, 'pilotage'],
    [`${S}/indicateurs/j1`, 'pilotage'],
    [`${S}/indicateurs`, 'reglages'],
    [`${S}/thematic`, 'reglages'],
    ['/e/E/admin/members', null],
    ['/super-admin', null],
  ])('%s → panneau %s', (chemin, attendu) => {
    expect(panneau(chemin)).toBe(attendu)
  })
})
