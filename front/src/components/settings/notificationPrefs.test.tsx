import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { NotificationPrefsApi } from '@/api/notificationPrefs.api.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import { svcRole } from '@/test/roles.ts'
import type { User } from '@/types/auth.ts'
import type { NotificationPrefs as Prefs } from '@/types/notificationPrefs.ts'
import { NotificationPrefs } from './notificationPrefs.tsx'

vi.mock('@/api/notificationPrefs.api.ts', () => ({
  NotificationPrefsApi: { get: vi.fn(), update: vi.fn() },
}))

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
        { id: 's2', name: 'Diabeto', ...svcRole('INTERVENANT'), affecte: true },
        {
          id: 's3',
          name: 'Implicite',
          ...svcRole('COORDINATEUR'),
          affecte: false,
        },
      ],
    },
  ],
}

const essentialSaufAbsent: Prefs = {
  level: 'essential',
  services: null,
  reminderDelay: 'eve',
  digest: 'now',
  app: {
    reminder: true,
    added: true,
    moved: true,
    absent: false,
    diag: true,
    end: true,
    full: true,
    mention: true,
    due: true,
    planning: true,
  },
  mail: {
    reminder: false,
    added: false,
    moved: false,
    absent: false,
    diag: false,
    end: false,
    full: false,
    mention: false,
    due: false,
    planning: false,
  },
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
  >
    {children}
  </QueryClientProvider>
)

describe('NotificationPrefs', () => {
  const put = vi.mocked(NotificationPrefsApi.update)
  const get = vi.mocked(NotificationPrefsApi.get)

  beforeEach(() => {
    useAuthStore.setState({ user })
    get.mockReset().mockResolvedValue(essentialSaufAbsent)
    put.mockReset().mockImplementation(async (p) => p)
  })

  it("choisir Tout coche toute l'app et les e-mails importants ; modifier une ligne passe en Personnalise", async () => {
    const u = userEvent.setup()
    render(<NotificationPrefs />, { wrapper })
    await u.click(await screen.findByRole('radio', { name: /^Tout/ }))
    expect(put).toHaveBeenLastCalledWith(
      expect.objectContaining({
        level: 'all',
        app: expect.objectContaining({ absent: true }),
        mail: expect.objectContaining({
          absent: false,
          reminder: true,
          moved: true,
          mention: true,
          due: true,
        }),
      }),
      expect.anything(),
    )
    await u.click(
      screen.getByRole('switch', { name: /Absence non justifiée dans l'app/ }),
    )
    expect(put).toHaveBeenLastCalledWith(
      expect.objectContaining({
        level: 'custom',
        app: expect.objectContaining({ absent: false }),
      }),
      expect.anything(),
    )
  })

  it("choisir Essentiel ne coche que les tâches dans l'app, aucun e-mail", async () => {
    get
      .mockReset()
      .mockResolvedValue({ ...essentialSaufAbsent, level: 'custom' })
    const u = userEvent.setup()
    render(<NotificationPrefs />, { wrapper })
    await u.click(await screen.findByRole('radio', { name: /Essentiel/ }))
    expect(put).toHaveBeenLastCalledWith(
      expect.objectContaining({
        level: 'essential',
        app: expect.objectContaining({
          absent: false,
          reminder: false,
          mention: true,
          due: true,
        }),
        mail: {
          reminder: false,
          added: false,
          moved: false,
          absent: false,
          diag: false,
          end: false,
          full: false,
          mention: false,
          due: false,
          planning: false,
        },
      }),
      expect.anything(),
    )
  })

  it('interrupteur E-mail d une ligne : PUT en Personnalise, seule la case changee', async () => {
    const u = userEvent.setup()
    render(<NotificationPrefs />, { wrapper })
    await u.click(
      await screen.findByRole('switch', {
        name: /Rappel avant mes rendez-vous par e-mail/,
      }),
    )
    expect(put).toHaveBeenLastCalledWith(
      expect.objectContaining({
        level: 'custom',
        mail: expect.objectContaining({ reminder: true }),
        app: expect.objectContaining({ reminder: true }),
      }),
      expect.anything(),
    )
  })

  it('couper l app d une ligne coupe aussi son e-mail, dans le meme PUT', async () => {
    get.mockReset().mockResolvedValue({
      ...essentialSaufAbsent,
      mail: { ...essentialSaufAbsent.mail, reminder: true },
    })
    const u = userEvent.setup()
    render(<NotificationPrefs />, { wrapper })
    await u.click(
      await screen.findByRole('switch', {
        name: /Rappel avant mes rendez-vous dans l'app/,
      }),
    )
    expect(put).toHaveBeenLastCalledWith(
      expect.objectContaining({
        level: 'custom',
        app: expect.objectContaining({ reminder: false }),
        mail: expect.objectContaining({ reminder: false }),
      }),
      expect.anything(),
    )
  })

  it('interrupteur e-mail desactive quand l app de la ligne est coupee', async () => {
    render(<NotificationPrefs />, { wrapper })
    expect(
      await screen.findByRole('switch', {
        name: /Absence non justifiée par e-mail/,
      }),
    ).toBeDisabled()
    expect(
      screen.getByRole('switch', {
        name: /Rappel avant mes rendez-vous par e-mail/,
      }),
    ).toBeEnabled()
  })

  it('carte Resume quotidien a 7 h : PUT digest daily, sans changer le niveau', async () => {
    const u = userEvent.setup()
    render(<NotificationPrefs />, { wrapper })
    await u.click(
      await screen.findByRole('radio', { name: /Résumé quotidien à 7 h/ }),
    )
    expect(put).toHaveBeenLastCalledWith(
      expect.objectContaining({ digest: 'daily', level: 'essential' }),
      expect.anything(),
    )
  })

  it('affiche l adresse e-mail du compte, sans donnees de sante', async () => {
    render(<NotificationPrefs />, { wrapper })
    expect(
      await screen.findByText(/À a@b\.fr, sans données de santé/),
    ).toBeInTheDocument()
  })

  it('defaut sans e-mail : carte Personnalise active, aucun interrupteur e-mail coche', async () => {
    get.mockReset().mockResolvedValue({
      level: 'custom',
      services: null,
      reminderDelay: 'eve',
      digest: 'now',
      app: {
        reminder: true,
        added: true,
        moved: true,
        absent: true,
        diag: true,
        end: true,
        full: true,
        mention: true,
        due: true,
        planning: true,
      },
      mail: {
        reminder: false,
        added: false,
        moved: false,
        absent: false,
        diag: false,
        end: false,
        full: false,
        mention: false,
        due: false,
        planning: false,
      },
    })
    render(<NotificationPrefs />, { wrapper })
    expect(
      await screen.findByRole('radio', { name: /Personnalisé/ }),
    ).toHaveAttribute('aria-checked', 'true')
    for (const switchEl of screen.getAllByRole('switch', {
      name: /par e-mail/,
    })) {
      expect(switchEl).toHaveAttribute('aria-checked', 'false')
    }
  })

  it('le dernier service coche ne se decoche pas', async () => {
    const u = userEvent.setup()
    render(<NotificationPrefs />, { wrapper })
    const cardio = await screen.findByRole('checkbox', { name: /Cardio/ })
    const diabeto = screen.getByRole('checkbox', { name: /Diabeto/ })
    expect(cardio).toHaveAttribute('aria-checked', 'true')
    expect(diabeto).toHaveAttribute('aria-checked', 'true')

    await u.click(cardio)
    expect(put).toHaveBeenLastCalledWith(
      expect.objectContaining({ services: ['s2'] }),
      expect.anything(),
    )
    expect(diabeto).toBeDisabled()
  })

  it('delai du rappel, sans toucher au niveau (pas une ligne de la grille)', async () => {
    const u = userEvent.setup()
    render(<NotificationPrefs />, { wrapper })
    await u.click(await screen.findByRole('button', { name: '1 h avant' }))
    expect(put).toHaveBeenLastCalledWith(
      expect.objectContaining({ reminderDelay: '1h', level: 'essential' }),
      expect.anything(),
    )
  })

  it('deux bascules rapprochees : un premier PUT qui echoue apres le succes du second ne doit pas effacer ce dernier', async () => {
    const u = userEvent.setup()
    let resolveSecond!: () => void
    let rejectFirst!: (error: unknown) => void
    const firstPut = new Promise<void>((_resolve, reject) => {
      rejectFirst = reject
    })
    const secondPut = new Promise<void>((resolve) => {
      resolveSecond = resolve
    })
    const tick = () => new Promise<void>((r) => setTimeout(r, 0))
    put
      .mockReset()
      .mockImplementationOnce((body: Prefs) => firstPut.then(() => body))
      .mockImplementationOnce((body: Prefs) => secondPut.then(() => body))

    render(<NotificationPrefs />, { wrapper })
    await u.click(
      await screen.findByRole('switch', {
        name: /Diagnostic éducatif à réaliser dans l'app/,
      }),
    )
    await u.click(
      screen.getByRole('switch', {
        name: /Fin de parcours : bilan à faire dans l'app/,
      }),
    )

    // Le second PUT (la bascule la plus recente) reussit en premier.
    await act(async () => {
      resolveSecond()
      await tick()
    })
    // Le premier PUT, en retard, echoue ensuite : son retour arriere n'efface pas le second.
    await act(async () => {
      rejectFirst(new Error('reseau'))
      await tick()
    })

    expect(
      screen.getByRole('switch', {
        name: /Fin de parcours : bilan à faire dans l'app/,
      }),
    ).toHaveAttribute('aria-checked', 'false')
    expect(
      screen.getByRole('switch', {
        name: /Diagnostic éducatif à réaliser dans l'app/,
      }),
    ).toHaveAttribute('aria-checked', 'false')
  })

  it('service quitte depuis l enregistrement : ni affiche, ni compte, ni renvoye', async () => {
    get.mockReset().mockResolvedValue({
      ...essentialSaufAbsent,
      services: ['s1', 'parti'],
    })
    const u = userEvent.setup()
    render(<NotificationPrefs />, { wrapper })
    const cardio = await screen.findByRole('checkbox', { name: /Cardio/ })
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    expect(cardio).toHaveAttribute('aria-checked', 'true')
    expect(cardio).toBeDisabled()

    await u.click(screen.getByRole('button', { name: '1 h avant' }))
    expect(put).toHaveBeenLastCalledWith(
      expect.objectContaining({ services: ['s1'] }),
      expect.anything(),
    )
    await u.click(screen.getByRole('checkbox', { name: /Diabeto/ }))
    expect(put).toHaveBeenLastCalledWith(
      expect.objectContaining({ services: ['s1', 's2'] }),
      expect.anything(),
    )
  })

  it('seuls des services quittes : tous les services affiches sont coches, rien de bloque', async () => {
    get.mockReset().mockResolvedValue({
      ...essentialSaufAbsent,
      services: ['parti'],
    })
    const u = userEvent.setup()
    render(<NotificationPrefs />, { wrapper })
    const cardio = await screen.findByRole('checkbox', { name: /Cardio/ })
    expect(cardio).toHaveAttribute('aria-checked', 'true')
    expect(cardio).not.toBeDisabled()
    await u.click(screen.getByRole('button', { name: '2 h avant' }))
    expect(put).toHaveBeenLastCalledWith(
      expect.objectContaining({ services: null }),
      expect.anything(),
    )
  })

  it('services null = tous coches', async () => {
    render(<NotificationPrefs />, { wrapper })
    const cardio = await screen.findByRole('checkbox', { name: /Cardio/ })
    const diabeto = screen.getByRole('checkbox', { name: /Diabeto/ })
    expect(cardio).toHaveAttribute('aria-checked', 'true')
    expect(diabeto).toHaveAttribute('aria-checked', 'true')
  })

  it('la ligne Modifications du planning est reservee aux administrateurs', async () => {
    const { rerender } = render(<NotificationPrefs />, { wrapper })
    await screen.findByRole('radio', { name: /^Tout/ })
    expect(screen.queryByText('Modifications du planning')).toBeNull()
    act(() =>
      useAuthStore.setState({
        user: {
          ...user,
          establishments: [{ ...user.establishments[0], role: 'ADMIN' }],
        } as User,
      }),
    )
    rerender(<NotificationPrefs />)
    expect(
      await screen.findByText('Modifications du planning'),
    ).toBeInTheDocument()
  })

  it('un non-administrateur garde sa valeur planning en changeant de niveau', async () => {
    get.mockReset().mockResolvedValue({
      ...essentialSaufAbsent,
      app: { ...essentialSaufAbsent.app, planning: false },
    })
    const u = userEvent.setup()
    render(<NotificationPrefs />, { wrapper })
    await u.click(await screen.findByRole('radio', { name: /^Tout/ }))
    expect(put).toHaveBeenLastCalledWith(
      expect.objectContaining({
        app: expect.objectContaining({ planning: false }),
      }),
      expect.anything(),
    )
  })
})
