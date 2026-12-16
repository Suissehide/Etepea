import { LocalizationProvider } from '@mui/x-date-pickers'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { InboxApi } from '@/api/inbox.api.ts'
import type { InboxService } from '@/queries/useInbox.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import { svcRole } from '@/test/roles.ts'
import type { User } from '@/types/auth.ts'
import type { Task } from '@/types/task.ts'
import { TasksPanel } from './tasksPanel.tsx'

// `main.tsx` enregistre ce greffon au demarrage ; le DatePicker d'echeance en depend (dayjs.utc).
dayjs.extend(utc)

vi.mock('@/api/inbox.api.ts', () => ({
  InboxApi: {
    tasks: vi.fn(),
    notifications: vi.fn(),
    members: vi.fn(),
    soignants: vi.fn(),
    patients: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    createTask: vi.fn(),
    setTaskDone: vi.fn(),
    updateTask: vi.fn(),
    deleteTask: vi.fn(),
    convocations: vi.fn(),
    setConvocationSent: vi.fn(),
    absences: vi.fn(),
    setAbsenceHandled: vi.fn(),
  },
}))

// useMatchRoute leve hors d'un RouterProvider ; un seul service ici, le repli services[0] suffit.
vi.mock('@/navigation/navigation.ts', () => ({ useCurrentScale: () => null }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    className,
  }: {
    children: ReactNode
    className?: string
  }) => (
    <a href="/agenda" className={className}>
      {children}
    </a>
  ),
}))

const s1: InboxService = {
  establishmentId: 'e1',
  serviceId: 's1',
  name: 'Cardio',
  canTasks: true,
  canWriteTasks: true,
  canConvocations: true,
  canWriteConvocations: true,
  soignantIds: [],
}

const task = (id: string, assigneeIds: string[]): Task => ({
  id,
  text: `Tache ${id}`,
  authorId: 'u2',
  assigneeIds,
  soignantIds: [],
  patient: null,
  dueDate: null,
  doneAt: null,
  createdAt: new Date().toISOString(),
})

const user: User = {
  id: 'u1',
  email: 'a@b.fr',
  firstName: 'Léo',
  lastName: 'C',
  isSuperAdmin: false,
  establishments: [
    {
      id: 'e1',
      name: 'CHU',
      role: 'MEMBER',
      services: [
        { id: 's1', name: 'Cardio', ...svcRole('INTERVENANT'), affecte: true },
      ],
    },
  ],
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
  >
    {children}
  </QueryClientProvider>
)

describe('TasksPanel', () => {
  beforeEach(() => {
    useAuthStore.setState({ user })
    vi.mocked(InboxApi.createTask).mockReset()
    vi.mocked(InboxApi.setTaskDone).mockReset()
    vi.mocked(InboxApi.patients).mockReset().mockResolvedValue([])
    vi.mocked(InboxApi.absences).mockReset().mockResolvedValue([])
    vi.mocked(InboxApi.soignants).mockReset().mockResolvedValue([])
    vi.mocked(InboxApi.members)
      .mockReset()
      .mockResolvedValue([
        {
          id: 'm1',
          role: { id: 'r-inter', name: 'Intervenant' },
          soignantIds: [],
          canTasks: true,
          user: {
            id: 'u1',
            email: 'a@b.fr',
            firstName: 'Léo',
            lastName: 'C',
            deactivatedAt: null,
            invitationStatus: null,
            invitationResendableAt: null,
          },
        },
        {
          id: 'm2',
          role: { id: 'r-inter', name: 'Intervenant' },
          soignantIds: [],
          canTasks: true,
          user: {
            id: 'u2',
            email: 'c@t.fr',
            firstName: 'Claire',
            lastName: 'Leroy',
            deactivatedAt: null,
            invitationStatus: null,
            invitationResendableAt: null,
          },
        },
      ])
  })

  it('@cl propose Claire Leroy ; la choisir cree une etiquette et cree la tache avec elle', async () => {
    const u = userEvent.setup()
    vi.mocked(InboxApi.createTask).mockResolvedValue(task('new', ['u2']))
    render(
      <TasksPanel
        services={[s1]}
        tasks={[]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    const input = screen.getByPlaceholderText(
      'Nouvelle tâche… tapez @ pour mentionner',
    )
    await u.type(input, 'Vérifier les ordonnances @cl')
    await u.click(await screen.findByRole('option', { name: /Claire Leroy/ }))
    expect(screen.getByText('@Claire Leroy')).toBeInTheDocument()
    expect(input).toHaveValue('Vérifier les ordonnances ')
    await u.keyboard('{Enter}')
    expect(InboxApi.createTask).toHaveBeenCalledWith(s1, {
      text: 'Vérifier les ordonnances',
      assigneeIds: ['u2'],
      soignantIds: [],
    })
  })

  it('mention au clavier : fleches puis Entree', async () => {
    const u = userEvent.setup()
    render(
      <TasksPanel
        services={[s1]}
        tasks={[]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    const input = screen.getByPlaceholderText(
      'Nouvelle tâche… tapez @ pour mentionner',
    )
    await u.type(input, 'x @')
    await screen.findByRole('option', { name: /Léo/ })
    await u.keyboard('{ArrowDown}{Enter}')
    expect(screen.getByText('@Claire Leroy')).toBeInTheDocument()
    expect(InboxApi.createTask).not.toHaveBeenCalled()
  })

  it('Ajouter est grise quand le texte est vide', () => {
    render(
      <TasksPanel
        services={[s1]}
        tasks={[]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeDisabled()
  })

  it('cocher envoie done, et la tache passe dans Terminees', async () => {
    const u = userEvent.setup()
    const t = { ...task('t1', ['u1']), service: s1 }
    const done = { ...t, doneAt: '2026-10-19T10:00:00Z' }
    vi.mocked(InboxApi.setTaskDone).mockResolvedValue(done)
    const { rerender } = render(
      <TasksPanel
        services={[s1]}
        tasks={[t]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    await u.click(screen.getByRole('checkbox', { name: /Tache t1/ }))
    expect(InboxApi.setTaskDone).toHaveBeenCalledWith(s1, 't1', true)
    rerender(
      <TasksPanel
        services={[s1]}
        tasks={[done]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
    )
    expect(
      screen.getByRole('button', { name: /Terminées · 1/ }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Tache t1')).toBeNull()
    await u.click(screen.getByRole('button', { name: /Terminées · 1/ }))
    expect(screen.getByText('Tache t1')).toHaveClass('line-through')
  })

  it('sans tasks:write : ni saisie ni case a cocher active, les taches restent lisibles', () => {
    const lecteur = { ...s1, canWriteTasks: false }
    render(
      <TasksPanel
        services={[lecteur]}
        tasks={[{ ...task('t1', ['u1']), service: lecteur }]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    expect(screen.getByText('Tache t1')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajouter' })).toBeNull()
    expect(screen.getByRole('checkbox', { name: /Tache t1/ })).toBeDisabled()
  })

  it('tache migree sans auteur : pas de "Par ..." devant le quand', () => {
    const sansAuteur = { ...task('t1', ['u1']), authorId: null, service: s1 }
    render(
      <TasksPanel
        services={[s1]}
        tasks={[sansAuteur]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    const row = screen
      .getByText('Tache t1')
      .closest('[data-task]') as HTMLElement
    expect(row.textContent).not.toContain('Par')
    expect(row.textContent).toContain("l'instant")
  })

  it('Pour moi masque les taches ou je ne suis ni tague ni auteur', async () => {
    const u = userEvent.setup()
    const autre = { ...task('t2', ['u2']), authorId: 'u2', service: s1 }
    render(
      <TasksPanel
        services={[s1]}
        tasks={[autre]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    expect(screen.getByText('Aucune tâche en cours')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Toutes' }))
    expect(screen.getByText('Tache t2')).toBeInTheDocument()
  })

  it('retient Toutes au prochain affichage, pas le saut vers une tache', async () => {
    const u = userEvent.setup()
    const autre = { ...task('t2', ['u2']), authorId: 'u2', service: s1 }
    const panel = (focus: { serviceId: string; taskId: string } | null) => (
      <TasksPanel
        services={[s1]}
        tasks={[autre]}
        focus={focus}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />
    )
    const first = render(panel({ serviceId: 's1', taskId: 't2' }), { wrapper })
    first.unmount()
    render(panel(null), { wrapper })
    expect(screen.getByText('Aucune tâche en cours')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Toutes' }))
    cleanup()
    render(panel(null), { wrapper })
    expect(screen.getByText('Tache t2')).toBeInTheDocument()
  })

  it('une mention cliquee filtre sur le service et surligne la tache, meme terminee', () => {
    const t = {
      ...task('t1', ['u1']),
      doneAt: '2026-10-19T10:00:00Z',
      service: s1,
    }
    render(
      <TasksPanel
        services={[s1]}
        tasks={[t]}
        focus={{ serviceId: 's1', taskId: 't1' }}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    expect(screen.getByText('Tache t1').closest('[data-task]')).toHaveAttribute(
      'data-highlighted',
      'true',
    )
  })

  it('une mention cliquee sur une tache ouverte ne deplie pas Terminees', () => {
    const ouverte = { ...task('t1', ['u1']), service: s1 }
    const terminee = {
      ...task('t2', ['u1']),
      doneAt: '2026-10-19T10:00:00Z',
      service: s1,
    }
    render(
      <TasksPanel
        services={[s1]}
        tasks={[ouverte, terminee]}
        focus={{ serviceId: 's1', taskId: 't1' }}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    expect(screen.getByText('Tache t1').closest('[data-task]')).toHaveAttribute(
      'data-highlighted',
      'true',
    )
    expect(screen.queryByText('Tache t2')).toBeNull()
  })

  it('un @... non resolu (ex. une adresse e-mail) reste intact dans le texte envoye', async () => {
    const u = userEvent.setup()
    vi.mocked(InboxApi.createTask).mockResolvedValue(task('new', []))
    render(
      <TasksPanel
        services={[s1]}
        tasks={[]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    const input = screen.getByPlaceholderText(
      'Nouvelle tâche… tapez @ pour mentionner',
    )
    await u.type(input, 'Écrire à dr.martin@chu.fr')
    expect(screen.queryByRole('listbox')).toBeNull()
    await u.keyboard('{Enter}')
    expect(InboxApi.createTask).toHaveBeenCalledWith(s1, {
      text: 'Écrire à dr.martin@chu.fr',
      assigneeIds: [],
      soignantIds: [],
    })
  })

  it('@Psychologue propose le metier avant les personnes ; le choisir cree l etiquette et envoie soignantIds', async () => {
    const u = userEvent.setup()
    vi.mocked(InboxApi.soignants)
      .mockReset()
      .mockResolvedValue([{ id: 'so1', name: 'Psychologue' }])
    vi.mocked(InboxApi.createTask).mockResolvedValue(task('new', []))
    render(
      <TasksPanel
        services={[s1]}
        tasks={[]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    const input = screen.getByPlaceholderText(
      'Nouvelle tâche… tapez @ pour mentionner',
    )
    await u.type(input, 'Voir @psy')
    const option = await screen.findByRole('option', { name: /Psychologue/ })
    expect(option.textContent).toContain('métier')
    await u.click(option)
    expect(screen.getByText('@Psychologue')).toBeInTheDocument()
    await u.keyboard('{Enter}')
    expect(InboxApi.createTask).toHaveBeenCalledWith(s1, {
      text: 'Voir',
      assigneeIds: [],
      soignantIds: ['so1'],
    })
  })

  it('une tache taguee sur mon metier apparait sous Pour moi', () => {
    const monService: InboxService = { ...s1, soignantIds: ['so1'] }
    const autre = {
      ...task('t1', []),
      authorId: 'u2',
      soignantIds: ['so1'],
      service: monService,
    }
    render(
      <TasksPanel
        services={[monService]}
        tasks={[autre]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    expect(screen.getByText('Tache t1')).toBeInTheDocument()
  })

  it('le bouton Échéance affiche le DatePicker (calendrier absent avant, present apres)', async () => {
    const u = userEvent.setup()
    render(
      <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="fr">
        <TasksPanel
          services={[s1]}
          tasks={[]}
          focus={null}
          onFocusDone={() => undefined}
          onClose={() => undefined}
        />
      </LocalizationProvider>,
      { wrapper },
    )
    expect(screen.queryByRole('grid')).toBeNull()
    expect(screen.queryAllByLabelText("Date d'échéance")).toHaveLength(0)
    await u.click(screen.getByRole('button', { name: 'Échéance' }))
    expect(await screen.findByRole('grid')).toBeInTheDocument()
    expect(
      screen.queryAllByLabelText("Date d'échéance").length,
    ).toBeGreaterThan(0)
  })

  it('Convocations : liste par date de RDV croissante, cocher marque la convocation envoyée', async () => {
    const u = userEvent.setup()
    const convocation = (id: string, startDate: string, lastName: string) => ({
      id,
      patient: {
        id: `p${id}`,
        firstName: 'Lou',
        lastName,
        birthDate: '1980-05-04T00:00:00.000Z',
      },
      appointment: {
        id: `a${id}`,
        startDate,
        type: 'ambulatory' as const,
        subThematic: { name: 'Glycémie' },
        slot: { thematic: { name: 'Nutrition' } },
      },
    })
    vi.mocked(InboxApi.convocations).mockResolvedValue([
      convocation('2', '2026-12-20T14:30:00.000Z', 'Loin'),
      convocation('1', '2026-12-12T09:00:00.000Z', 'Proche'),
    ])
    vi.mocked(InboxApi.setConvocationSent).mockResolvedValue()
    render(
      <TasksPanel
        services={[s1]}
        tasks={[]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    await u.click(screen.getByRole('button', { name: 'Convocations' }))
    const boxes = await screen.findAllByRole('button', {
      name: /Convocation envoyée à/,
    })
    expect(boxes.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Convocation envoyée à PROCHE Lou',
      'Convocation envoyée à LOIN Lou',
    ])
    expect(screen.getAllByText(/04\/05\/1980/)).toHaveLength(2)
    expect(
      screen.getByText(/12\/12\/2026 09:00 · Ambulatoire/),
    ).toBeInTheDocument()
    expect(screen.getAllByText(/Nutrition · Glycémie/)).toHaveLength(2)
    await u.click(boxes[0] as HTMLElement)
    expect(InboxApi.setConvocationSent).toHaveBeenCalledWith(
      s1,
      expect.objectContaining({ id: '1' }),
      true,
    )
    // Le rechargement ne la renvoie plus : elle reste affichée, cochée, et se décoche.
    vi.mocked(InboxApi.convocations).mockResolvedValue([
      convocation('2', '2026-12-20T14:30:00.000Z', 'Loin'),
    ])
    const box = screen.getByRole('button', {
      name: 'Convocation envoyée à PROCHE Lou',
    })
    expect(box).toHaveAttribute('aria-pressed', 'true')
    await u.click(box)
    expect(InboxApi.setConvocationSent).toHaveBeenLastCalledWith(
      s1,
      expect.objectContaining({ id: '1' }),
      false,
    )
    expect(box).toHaveAttribute('aria-pressed', 'false')
  })

  it('Absences : celles annoncées par les patients, cochées une fois traitées', async () => {
    const u = userEvent.setup()
    const absence = (id: string, note: string | null, handled: boolean) => ({
      id,
      patient: {
        id: `p${id}`,
        firstName: 'Michel',
        lastName: `Durand${id}`,
        birthDate: null,
      },
      appointment: {
        id: `a${id}`,
        startDate: '2026-12-20T10:00:00.000Z',
        type: null,
        subThematic: null,
        slot: { thematic: { name: 'Activité physique' } },
      },
      absenceAnnouncedAt: new Date().toISOString(),
      absenceNote: note,
      absenceHandledAt: handled ? new Date().toISOString() : null,
    })
    vi.mocked(InboxApi.absences).mockResolvedValue([
      absence('1', 'Dentiste', false),
      absence('2', null, true),
    ])
    vi.mocked(InboxApi.setAbsenceHandled).mockResolvedValue()
    render(
      <TasksPanel
        services={[s1]}
        tasks={[]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    await u.click(await screen.findByRole('button', { name: 'Absences · 1' }))
    const box = await screen.findByRole('checkbox', {
      name: 'Absence de DURAND1 Michel traitée',
    })
    expect(screen.getByText(/« Dentiste »/)).toBeInTheDocument()
    expect(screen.getByText(/Activité physique/)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Traitées · 1/ }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('checkbox', { name: /DURAND2/ }),
    ).not.toBeInTheDocument()
    await u.click(box)
    expect(InboxApi.setAbsenceHandled).toHaveBeenCalledWith(
      s1,
      expect.objectContaining({ id: '1' }),
      true,
    )
  })

  it('Convocations : 50 lignes d abord, la suite quand le bas de la liste apparait', async () => {
    const u = userEvent.setup()
    let reveal: (() => void) | undefined
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
          reveal = () => cb([{ isIntersecting: true }])
        }
        observe = vi.fn()
        disconnect = vi.fn()
      },
    )
    vi.mocked(InboxApi.convocations).mockResolvedValue(
      Array.from({ length: 60 }, (_, i) => ({
        id: `c${i}`,
        patient: {
          id: `p${i}`,
          firstName: 'Lou',
          lastName: `P${i}`,
          birthDate: null,
        },
        appointment: {
          id: `a${i}`,
          startDate: `2026-12-${String(11 + (i % 15)).padStart(2, '0')}T09:00:00.000Z`,
          type: null,
          subThematic: null,
          slot: { thematic: null },
        },
      })),
    )
    render(
      <TasksPanel
        services={[s1]}
        tasks={[]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    await u.click(screen.getByRole('button', { name: 'Convocations' }))
    expect(
      await screen.findAllByRole('button', { name: /Convocation envoyée à/ }),
    ).toHaveLength(50)
    act(() => reveal?.())
    expect(
      screen.getAllByRole('button', { name: /Convocation envoyée à/ }),
    ).toHaveLength(60)
    vi.unstubAllGlobals()
  })

  it('Convocations : à heure égale, la ligne cochée garde sa place après le rechargement', async () => {
    const u = userEvent.setup()
    const at = (id: string, lastName: string) => ({
      id,
      patient: { id: `p${id}`, firstName: 'Lou', lastName, birthDate: null },
      appointment: {
        id: `a${id}`,
        startDate: '2026-12-12T08:30:00.000Z',
        type: null,
        subThematic: null,
        slot: { thematic: null },
      },
    })
    vi.mocked(InboxApi.convocations).mockResolvedValue([
      at('1', 'Alpha'),
      at('2', 'Beta'),
    ])
    vi.mocked(InboxApi.setConvocationSent).mockImplementation(() => {
      vi.mocked(InboxApi.convocations).mockResolvedValue([at('2', 'Beta')])
      return Promise.resolve()
    })
    render(
      <TasksPanel
        services={[s1]}
        tasks={[]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    await u.click(screen.getByRole('button', { name: 'Convocations' }))
    const [first] = await screen.findAllByRole('button', {
      name: /Convocation envoyée à/,
    })
    await u.click(first as HTMLElement)
    await vi.waitFor(() =>
      expect(InboxApi.convocations).toHaveBeenCalledTimes(2),
    )
    const boxes = screen.getAllByRole('button', {
      name: /Convocation envoyée à/,
    })
    expect(boxes.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Convocation envoyée à ALPHA Lou',
      'Convocation envoyée à BETA Lou',
    ])
    expect(boxes[0]).toHaveAttribute('aria-pressed', 'true')
  })

  it('cliquer sur une tache la modifie ; Enregistrer envoie le texte et garde les mentions', async () => {
    const u = userEvent.setup()
    vi.mocked(InboxApi.updateTask).mockResolvedValue(task('t1', ['u1']))
    render(
      <TasksPanel
        services={[s1]}
        tasks={[{ ...task('t1', ['u1']), service: s1 }]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    await u.click(screen.getByRole('button', { name: 'Tache t1' }))
    const input = screen.getByRole('textbox', { name: 'Modifier la tâche' })
    expect(input).toHaveValue('Tache t1')
    await u.clear(input)
    await u.type(input, 'Tache corrigée{Shift>}{Enter}{/Shift}ligne 2')
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(InboxApi.updateTask).toHaveBeenCalledWith(s1, 't1', {
      text: 'Tache corrigée\nligne 2',
      assigneeIds: ['u1'],
      soignantIds: [],
    })
    expect(
      await screen.findByRole('button', { name: 'Tache t1' }),
    ).toBeInTheDocument()
  })

  it('une tache terminee se supprime par sa croix', async () => {
    const u = userEvent.setup()
    vi.mocked(InboxApi.deleteTask).mockResolvedValue()
    const finie = {
      ...task('t9', ['u1']),
      doneAt: new Date().toISOString(),
      service: s1,
    }
    render(
      <TasksPanel
        services={[s1]}
        tasks={[{ ...task('t8', ['u1']), service: s1 }, finie]}
        focus={null}
        onFocusDone={() => undefined}
        onClose={() => undefined}
      />,
      { wrapper },
    )
    expect(
      screen.queryByRole('button', { name: 'Supprimer la tâche Tache t8' }),
    ).not.toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: /Terminées/ }))
    await u.click(
      screen.getByRole('button', { name: 'Supprimer la tâche Tache t9' }),
    )
    expect(InboxApi.deleteTask).toHaveBeenCalledWith(s1, 't9')
  })
})
