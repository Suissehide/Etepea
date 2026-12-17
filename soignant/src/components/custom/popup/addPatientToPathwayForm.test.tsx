import { useToastStore } from '@etepea/ui/useToast'
import { LocalizationProvider } from '@mui/x-date-pickers'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useAuthStore } from '@/store/useAuthStore.ts'
import { ctxRole } from '@/test/roles.ts'
import type { PathwayEnrollment, Patient } from '@/types/patient.ts'
import { AddPatientToPathwayForm } from './addPatientToPathwayForm.tsx'

dayjs.extend(utc)

const context = {
  establishmentId: 'e1',
  serviceId: 's1',
  establishmentRole: 'ADMIN' as const,
  ...ctxRole('COORDINATEUR'),
}

const template = (mainTag: string, extra = {}) => ({
  id: `t-${mainTag}`,
  name: mainTag,
  color: '#2563eb',
  mainTag,
  secondaryTags: [],
  firstAppointmentOnly: false,
  prerequisiteIDs: [],
  ...extra,
})

const TEMPLATES = [
  template('RI'),
  template('STRESS', { optional: true }),
  template('PSY', {
    transmissionNotesRequired: true,
    firstAppointmentOnly: true,
  }),
]

const PREVIEWS: Record<
  string,
  {
    startDate: string | null
    from: string
    reason?: string
    thematicID?: string
    remainingPlaces?: number
  }
> = {
  RI: {
    startDate: '2026-12-07T09:00:00.000Z',
    from: '2026-11-06',
    remainingPlaces: 3,
  },
  STRESS: {
    startDate: null,
    from: '2026-12-07T09:00:00.000Z',
    reason: 'Aucune session disponible',
  },
  PSY: {
    startDate: '2026-10-14T09:00:00.000Z',
    from: '2026-11-06',
    thematicID: 'th-psy',
  },
}

const json = (body: unknown) => ({
  ok: true,
  status: 200,
  json: () => Promise.resolve(body),
})

let enrolled: PathwayEnrollment[] | null = null
let enrolledWithin: boolean | undefined
let previewWithin: boolean | undefined
let enrolledGaps: boolean | undefined
let previewGaps: boolean | undefined

const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
  const url = input.toString()
  const path = new URL(url).pathname
  const body = init?.body ? JSON.parse(init.body as string) : undefined
  if (path.endsWith('/pathway-template')) {
    return { ...json(TEMPLATES), url }
  }
  if (path.endsWith('/thematic')) {
    return {
      ...json([
        { id: 'th-psy', name: 'Psychologie', duration: 45 },
        { id: 'th-diet', name: 'Diététique', duration: 30 },
      ]),
      url,
    }
  }
  if (path.endsWith('/sub-thematics')) {
    return {
      ...json([
        {
          id: 'st-1',
          name: 'Gestion du stress',
          duration: 45,
          thematics: [{ id: 'th-psy' }],
        },
        {
          id: 'st-2',
          name: 'Équilibre alimentaire',
          duration: 30,
          thematics: [{ id: 'th-diet' }],
        },
      ]),
      url,
    }
  }
  if (path.endsWith('/patient/enroll/preview')) {
    previewWithin = body.optionalsWithinPrincipal
    previewGaps = body.optionalsAllowGaps
    return {
      ...json(
        body.pathways.map((p: PathwayEnrollment) => ({
          tag: p.tag,
          ...PREVIEWS[p.tag],
        })),
      ),
      url,
    }
  }
  if (path.endsWith('/patient/p1/enroll')) {
    enrolled = body.pathways
    enrolledWithin = body.optionalsWithinPrincipal
    enrolledGaps = body.optionalsAllowGaps
    return {
      ...json({ patient: {}, enrollments: [], failedEnrollments: [] }),
      url,
    }
  }
  throw new Error(`Appel fetch non attendu dans ce test : ${url}`)
})

const patient = { id: 'p1', firstName: 'Sabrina', lastName: 'Bernadet' }

const renderForm = async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="fr">
        <AddPatientToPathwayForm patient={patient as Patient} />
      </LocalizationProvider>
    </QueryClientProvider>,
  )
  await userEvent.click(
    screen.getByRole('button', { name: /Inscrire à un parcours/i }),
  )
  await screen.findByText('Bernadet Sabrina')
}

const addPathway = async (tag: string, kind = 'principal') => {
  await userEvent.click(
    screen.getByRole('button', {
      name: new RegExp(`Ajouter un parcours ${kind}…`),
    }),
  )
  await userEvent.click(
    await screen.findByRole('button', { name: new RegExp(`^${tag}`) }),
  )
}

const rows = (list = 0) =>
  within(screen.getAllByRole('list')[list])
    .getAllByRole('listitem')
    .map((li) => li.textContent ?? '')

beforeEach(() => {
  enrolled = null
  enrolledWithin = undefined
  previewWithin = undefined
  useAuthStore.setState({ context })
  useToastStore.setState({ toasts: [] })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AddPatientToPathwayForm', () => {
  it('ajoute le parcours choisi sans autre clic, et permet de le rajouter', async () => {
    await renderForm()
    await addPathway('RI')

    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toContain('RI')
    await userEvent.click(
      screen.getByRole('button', { name: /Ajouter un parcours principal…/ }),
    )
    expect(screen.getByRole('button', { name: /^RI/ })).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /^STRESS/ }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^PSY/ })).toHaveTextContent(
      'Individuel',
    )
    await userEvent.click(screen.getByRole('button', { name: /^RI/ }))
    expect(rows()).toHaveLength(2)
  })

  it('affiche le départ ou le blocage de chaque parcours et n inscrit que les planifiables', async () => {
    await renderForm()
    await addPathway('RI')
    await addPathway('STRESS', 'optionnel')

    expect(await screen.findByText('Départ le 07/12/2026')).toBeInTheDocument()
    expect(screen.getByText('3 places restantes')).toBeInTheDocument()
    expect(screen.getByText('Aucune date')).toBeInTheDocument()
    expect(screen.getByText('Aucune session disponible')).toBeInTheDocument()
    expect(
      screen.getByText('1 parcours planifiable · 1 sans date : il sera ignoré'),
    ).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', { name: 'Inscrire à 1 parcours' }),
    )
    await waitFor(() => expect(enrolled?.map((p) => p.tag)).toEqual(['RI']))
  })

  it('les flèches réordonnent la liste et l inscription suit le nouvel ordre', async () => {
    await renderForm()
    await addPathway('RI')
    await addPathway('PSY')
    await screen.findByText('Départ le 14/10/2026')

    const [, second] = screen.getAllByRole('button', { name: 'Monter' })
    await userEvent.click(second)
    expect(rows()[0]).toContain('PSY')
    expect(screen.getAllByRole('button', { name: 'Monter' })[0]).toBeDisabled()

    await userEvent.type(
      screen.getAllByLabelText(/Notes de transmission/)[0],
      'Anxiété',
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Inscrire à 2 parcours' }),
    )
    await waitFor(() =>
      expect(enrolled?.map((p) => p.tag)).toEqual(['PSY', 'RI']),
    )
  })

  it('bloque l inscription tant que les notes obligatoires du parcours sont vides', async () => {
    await renderForm()
    await addPathway('PSY')
    await screen.findByText('Départ le 14/10/2026')

    const submit = screen.getByRole('button', { name: 'Inscrire à 1 parcours' })
    expect(submit).toBeDisabled()

    await userEvent.type(
      screen.getByLabelText(/Notes de transmission/),
      'Anxiété',
    )
    expect(submit).toBeEnabled()
  })

  it('parcours individuel : affiche la thématique du premier créneau et filtre les sous-thématiques', async () => {
    await renderForm()
    await addPathway('PSY')
    await screen.findByText('Départ le 14/10/2026')

    expect(await screen.findByText('Psychologie (45min)')).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Sous-thématique'))
    expect(
      await screen.findByText('Gestion du stress (45 min)'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('Équilibre alimentaire (30 min)'),
    ).not.toBeInTheDocument()
  })

  it("range l'optionnel dans sa liste, le date au début du principal et laisse le back fixer sa date", async () => {
    await renderForm()
    await addPathway('STRESS', 'optionnel')
    await addPathway('RI')

    expect(rows(0)[0]).toContain('RI')
    expect(rows(1)[0]).toContain('STRESS')
    await screen.findByText('Départ le 07/12/2026')
    // Le sélecteur de date MUI rend la date en sections, sans valeur d'input.
    await waitFor(() => expect(rows(1)[0]).toMatch(/(07\/12|12\/07)\/2026/))
    await userEvent.click(
      screen.getByRole('button', { name: 'Inscrire à 1 parcours' }),
    )
    await waitFor(() => expect(enrolled?.[0]).toMatchObject({ tag: 'RI' }))
    expect(enrolled?.[0].startDate).toBeUndefined()
  })

  it("l'interrupteur des optionnels, coché par défaut, part avec l'aperçu et l'inscription", async () => {
    await renderForm()
    await addPathway('RI')
    await addPathway('STRESS', 'optionnel')
    await screen.findByText('Départ le 07/12/2026')
    expect(previewWithin).toBe(true)

    await userEvent.click(
      screen.getByRole('switch', {
        name: 'Rendez-vous compris dans la durée du parcours principal',
      }),
    )
    await waitFor(() => expect(previewWithin).toBe(false))
    await userEvent.click(
      screen.getByRole('button', { name: 'Inscrire à 1 parcours' }),
    )
    await waitFor(() => expect(enrolledWithin).toBe(false))
  })

  it("l'interrupteur du créneau le plus tôt, décoché par défaut, part avec l'aperçu et l'inscription", async () => {
    await renderForm()
    await addPathway('RI')
    await addPathway('STRESS', 'optionnel')
    await screen.findByText('Départ le 07/12/2026')
    expect(previewGaps).toBe(false)

    await userEvent.click(
      screen.getByRole('switch', {
        name: 'Prendre le créneau le plus tôt, même avec un trou dans la journée',
      }),
    )
    await waitFor(() => expect(previewGaps).toBe(true))
    await userEvent.click(
      screen.getByRole('button', { name: 'Inscrire à 1 parcours' }),
    )
    await waitFor(() => expect(enrolledGaps).toBe(true))
  })
})
