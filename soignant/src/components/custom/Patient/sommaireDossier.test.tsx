import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useAuthStore } from '@/store/useAuthStore.ts'
import { useDiagnosticStore } from '@/store/useDiagnosticStore.ts'
import { ctxRole } from '@/test/roles.ts'
import { lireRechercheDuDossier } from './dossier.ts'
import { SommaireDossier } from './sommaireDossier.tsx'

// `main.tsx` enregistre ce greffon au démarrage.
dayjs.extend(utc)

vi.mock('@/queries/useDiagnosticEducatif.ts', () => ({
  useDiagnosticsByPatientQuery: () => ({
    diagnostics: [
      { id: 'g2', title: 'Bilan intermédiaire', createdAt: '2026-12-10' },
      { id: 'g1', title: 'Diagnostic initial', createdAt: '2026-12-02' },
    ],
  }),
}))
vi.mock('@/queries/usePatientPortal.ts', () => ({
  usePatientPortalQuery: () => ({
    data: {
      account: { email: 'm@test.fr' },
      caregivers: [],
      documents: [
        { id: 'd1', readAt: null },
        { id: 'd2', readAt: 'x' },
      ],
    },
  }),
}))
vi.mock('../popup/addDiagnosticForm.tsx', () => ({
  default: ({ trigger }: { trigger: React.ReactNode }) => trigger,
}))

const monter = async (url: string) => {
  const root = createRootRoute()
  const fiche = createRoute({
    getParentRoute: () => root,
    path: '/e/$establishmentId/s/$serviceId/patient/$patientID',
    validateSearch: lireRechercheDuDossier,
    component: SommaireDossier,
  })
  const router = createRouter({
    routeTree: root.addChildren([fiche]),
    history: createMemoryHistory({ initialEntries: [url] }),
  })
  render(<RouterProvider router={router} />)
  await screen.findByRole('navigation', { name: 'Dossier du patient' })
  return router
}

const BASE = '/e/e1/s/s1/patient/p1'

describe('Sommaire du dossier dans le panneau', () => {
  beforeEach(() => {
    useDiagnosticStore.setState({ selectedId: null })
    useAuthStore.setState({
      context: {
        establishmentId: 'e1',
        serviceId: 's1',
        establishmentRole: 'MEMBER',
        ...ctxRole('COORDINATEUR'),
      },
    })
  })
  afterEach(cleanup)

  it('liste les sections et porte la section dans l adresse', async () => {
    const router = await monter(BASE)
    const nav = screen.getByRole('navigation', { name: 'Dossier du patient' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual([
      'Aperçu général',
      'Informations',
      'Planning',
      'Diagnostic éducatif2',
      'Objectifs',
      'Courriers',
      'Espace patient',
    ])
    expect(
      within(nav).getByRole('link', { current: 'page' }),
    ).toHaveTextContent('Aperçu général')
    await userEvent.click(within(nav).getByRole('link', { name: 'Planning' }))
    expect(router.state.location.search).toEqual({ section: 'planning' })
  })

  it('déplie les diagnostics sous leur entrée ; en choisir un l ouvre', async () => {
    await monter(`${BASE}?section=diagnostic`)
    const choix = screen.getByRole('button', { name: /Bilan intermédiaire/ })
    expect(
      screen.getByRole('button', { name: /Nouveau diagnostic/ }),
    ).toBeVisible()
    await userEvent.click(choix)
    expect(useDiagnosticStore.getState().selectedId).toBe('g2')
    expect(choix).toHaveAttribute('aria-current', 'page')
  })

  it('déplie les rubriques de l espace patient, avec les non-lus', async () => {
    await monter(`${BASE}?section=espace-patient`)
    const documents = screen.getByRole('link', { name: /Documents/ })
    expect(documents).toHaveTextContent('1 non lu')
    expect(documents).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Activité' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Proches/ })).toBeNull()
  })
})
