import Boom from '@hapi/boom'

import {
  DiagnosticEducatifDomain,
  reponsesModifiables,
} from '../../../main/domain/diagnosticEducatif.domain'
import type { IocContainer } from '../../../main/types/application/ioc'
import type { DiagnosticSection } from '../../../main/utils/diagnostic-modele'

const sections: DiagnosticSection[] = [
  {
    id: 's1',
    label: 'S',
    group: '',
    questions: [
      { id: 'q1', label: 'Q1', type: 'short_text' },
      { id: 'q2', label: 'Q2', type: 'short_text', archivedAt: '2026-12-01' },
    ],
  },
  {
    id: 's2',
    label: 'Retirée',
    group: '',
    archivedAt: '2026-12-01',
    questions: [{ id: 'q3', label: 'Q3', type: 'short_text' }],
  },
]

const buildDomain = (known: { templates: string[] }) => {
  const created: unknown[] = []
  const updated: unknown[] = []
  const container = {
    diagnosticEducatifRepository: {
      findByID: () =>
        Promise.resolve({
          id: 'diag-1',
          templateId: 'tpl1',
          answers: { q1: 'avant', q2: 'figee' },
        }),
      create: (params: unknown) => {
        created.push(params)
        return Promise.resolve({ id: 'diag', ...(params as object) })
      },
      update: (_id: string, params: unknown) => {
        updated.push(params)
        return Promise.resolve({ id: 'diag', ...(params as object) })
      },
    },
    diagnosticEducatifTemplateRepository: {
      findByID: (id: string) =>
        known.templates.includes(id)
          ? Promise.resolve({ id, sections })
          : Promise.reject(Boom.notFound('DiagnosticEducatifTemplate')),
    },
    patientServiceFileDomain: { ensureExists: () => Promise.resolve() },
    appEventBus: { emit: () => undefined },
  } as unknown as IocContainer
  return { domain: new DiagnosticEducatifDomain(container), created, updated }
}

describe('DiagnosticEducatifDomain', () => {
  it('cree quand le modele est connu du tenant', async () => {
    const { domain, created } = buildDomain({ templates: ['tpl1'] })
    await domain.create(
      { patientId: 'p', templateId: 'tpl1', answers: { q1: 'x', q3: 'y' } },
      'user-1',
    )
    expect(created).toEqual([
      { patientId: 'p', templateId: 'tpl1', answers: { q1: 'x' } },
    ])
  })

  it('refuse un modele inconnu du tenant en 404 (creation)', async () => {
    const { domain } = buildDomain({ templates: [] })
    await expect(
      domain.create({ patientId: 'p', templateId: 'autre' }, 'user-1'),
    ).rejects.toMatchObject({ output: { statusCode: 404 } })
  })

  it('fusionne les reponses sans toucher aux questions retirees', async () => {
    const { domain, updated } = buildDomain({ templates: ['tpl1'] })
    await domain.update(
      'diag-1',
      { answers: { q1: 'apres', q2: 'force', inconnue: 1 } },
      'user-1',
    )
    expect(updated).toEqual([
      { title: undefined, answers: { q1: 'apres', q2: 'figee' } },
    ])
  })

  it('reponsesModifiables ne garde que les questions actives', () => {
    expect(reponsesModifiables(sections, { q1: 1, q2: 2, q3: 3 })).toEqual({
      q1: 1,
    })
  })
})
