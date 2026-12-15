import {
  assertSectionsCompatibles,
  countAnswers,
} from '../../../main/domain/diagnosticEducatifTemplate.domain'
import type { DiagnosticSection } from '../../../main/utils/diagnostic-modele'

const avec = (
  type: 'scale' | 'short_text',
  ids = ['q1'],
): DiagnosticSection[] => [
  {
    id: 's',
    label: 'S',
    group: '',
    questions: ids.map((id) => ({ id, label: id, type })),
  },
]

describe('modeles de diagnostic', () => {
  it('compte les reponses non vides par question', () => {
    expect(
      countAnswers([
        { q1: 'a', q2: '' },
        { q1: 3, q2: [] },
        { q2: null },
        null,
      ]),
    ).toEqual({ q1: 2 })
  })

  it('fige le type d une question deja repondue', () => {
    expect(() =>
      assertSectionsCompatibles(avec('scale'), avec('short_text'), { q1: 2 }),
    ).toThrow(/fixé/)
  })

  it('laisse changer le type sans reponse', () => {
    expect(() =>
      assertSectionsCompatibles(avec('scale'), avec('short_text'), {}),
    ).not.toThrow()
  })

  it('refuse de supprimer une question repondue', () => {
    expect(() =>
      assertSectionsCompatibles(avec('scale'), avec('scale', []), { q1: 1 }),
    ).toThrow(/retirez/)
  })
})
