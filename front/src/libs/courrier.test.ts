import { describe, expect, it } from 'vitest'

import { champsDe, fusionner } from './courrier.ts'

describe('fusionner', () => {
  it('remplace les champs connus et blanchit les inconnus', () => {
    expect(
      fusionner('Cher {{medecin.nom}}, {{ patient.nom }} {{x.y}}.', {
        'medecin.nom': 'Dr Martin',
        'patient.nom': 'Paul Test',
      }),
    ).toBe('Cher Dr Martin, Paul Test .')
  })

  it('liste les champs du modèle', () => {
    expect(champsDe('{{a.b}} et {{c.d}}')).toEqual(['a.b', 'c.d'])
  })
})
