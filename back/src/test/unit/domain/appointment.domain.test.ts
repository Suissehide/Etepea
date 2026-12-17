import Boom from '@hapi/boom'

import { AppointmentDomain } from '../../../main/domain/appointment.domain'
import type { IocContainer } from '../../../main/types/application/ioc'

// Sous-thématiques connues du tenant, avec les thématiques auxquelles elles se rattachent.
const buildDomain = (known: Record<string, string[]>, current?: string) => {
  const created: unknown[] = []
  const updated: unknown[] = []
  const notFound = (name: string) =>
    Promise.reject(Boom.notFound(`${name} not found`))
  const container = {
    appointmentRepository: {
      create: (params: unknown) => {
        created.push(params)
        return Promise.resolve({ id: 'apt', ...(params as object) })
      },
      update: (_id: string, params: unknown) => {
        updated.push(params)
        return Promise.resolve({
          id: 'apt',
          startDate: base.startDate,
          slotID: 'slot-1',
          appointmentPatients: [],
          ...(params as object),
        })
      },
      findByID: () =>
        Promise.resolve({
          id: 'apt',
          startDate: base.startDate,
          slotID: 'slot-1',
          subThematicId: current,
          appointmentPatients: [],
          slot: { location: null },
        }),
    },
    slotDomain: {
      findByID: (id: string) =>
        Promise.resolve({
          id,
          locked: false,
          thematicId: 'th-A',
        }),
    },
    subThematicRepository: {
      findByID: (id: string) =>
        known[id]
          ? Promise.resolve({
              id,
              thematics: known[id].map((t) => ({ id: t })),
            })
          : notFound('SubThematic'),
    },
    appEventBus: { emit: () => undefined },
    notificationDispatcher: {
      snapshot: () => Promise.resolve([]),
      patientsAdded: () => undefined,
      absent: () => undefined,
      moved: () => undefined,
      cancelled: () => undefined,
      enrolled: () => undefined,
      slotFilled: () => undefined,
    },
  } as unknown as IocContainer
  return { domain: new AppointmentDomain(container), created, updated }
}

const base = {
  startDate: new Date(),
  endDate: new Date(),
  slotID: 'slot-1',
  patientIDs: ['p1'],
}

describe('AppointmentDomain sous-thematique', () => {
  const known = { a1: ['th-A', 'th-B'], b1: ['th-B'] }

  it('cree quand la sous-thematique est rattachee a la thematique du creneau', async () => {
    const { domain, created } = buildDomain(known)
    await domain.create({ ...base, subThematicId: 'a1' } as never, 'user-1')
    expect(created).toHaveLength(1)
  })

  it('refuse une sous-thematique inconnue du tenant en 404 (creation)', async () => {
    const { domain } = buildDomain(known)
    await expect(
      domain.create({ ...base, subThematicId: 'autre' } as never, 'user-1'),
    ).rejects.toMatchObject({ output: { statusCode: 404 } })
  })

  it('refuse une sous-thematique d une autre thematique en 400 (creation)', async () => {
    const { domain, created } = buildDomain(known)
    await expect(
      domain.create({ ...base, subThematicId: 'b1' } as never, 'user-1'),
    ).rejects.toMatchObject({ output: { statusCode: 400 } })
    expect(created).toHaveLength(0)
  })

  it('ignore une sous-thematique absente en creation', async () => {
    const { domain, created } = buildDomain({})
    await domain.create(base as never, 'user-1')
    expect(created).toHaveLength(1)
  })

  it('refuse une sous-thematique d une autre thematique en 400 (mise a jour)', async () => {
    const { domain, updated } = buildDomain(known)
    await expect(
      domain.update('apt-1', { subThematicId: 'b1' } as never, 'user-1'),
    ).rejects.toMatchObject({ output: { statusCode: 400 } })
    expect(updated).toHaveLength(0)
  })

  it('met a jour avec une sous-thematique rattachee, ou sans en parler', async () => {
    const { domain, updated } = buildDomain(known)
    await domain.update('apt-1', { subThematicId: 'a1' } as never, 'user-1')
    await domain.update('apt-1', {} as never, 'user-1')
    expect(updated).toHaveLength(2)
  })

  it('garde la sous-thematique deja portee meme detachee, mais la verifie au deplacement', async () => {
    const { domain, updated } = buildDomain(known, 'b1')
    await domain.update('apt-1', { subThematicId: 'b1' } as never, 'user-1')
    expect(updated).toHaveLength(1)
    await expect(
      domain.update(
        'apt-1',
        { subThematicId: 'b1', slotID: 'slot-2' } as never,
        'user-1',
      ),
    ).rejects.toMatchObject({ output: { statusCode: 400 } })
  })
})
