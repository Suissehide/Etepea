import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { DiagnosticSection } from '@/types/diagnosticEducatif.ts'
import { ModeleEditor } from './modeleEditor.tsx'

// Éditeur commun (maquette 42b) : le modèle s'enregistre seul, après une pause de frappe.
const sections: DiagnosticSection[] = [
  {
    id: 's1',
    label: 'Connaissances sur la maladie',
    group: "Qu'est-ce qu'il sait ?",
    questions: [
      {
        id: 'q1',
        label: 'Niveau de connaissance',
        type: 'scale',
        min: 0,
        max: 10,
      },
      {
        id: 'q2',
        label: 'Mécanismes',
        type: 'multi_choice',
        options: ['Athérome', 'Caillot'],
      },
    ],
  },
  {
    id: 's2',
    label: 'Tabac',
    group: 'Savoir-faire',
    questions: [],
  },
]

const monter = () => {
  const onSave = vi.fn(async (_sections: DiagnosticSection[]) => null)
  render(<ModeleEditor sections={sections} answerCounts={{}} onSave={onSave} />)
  return onSave
}

const derniereSauvegarde = (onSave: ReturnType<typeof monter>) =>
  onSave.mock.calls.at(-1)?.[0] ?? []

describe('ModeleEditor — éditeur commun', () => {
  it('montre les types, les réponses et le groupe de la section', () => {
    monter()
    const carte = screen.getByRole('region', {
      name: 'Connaissances sur la maladie',
    })
    expect(within(carte).getByText('Athérome · Caillot')).toBeInTheDocument()
    expect(within(carte).getByText('Choix multiple')).toBeInTheDocument()
    expect(
      within(carte).getByText("Qu'est-ce qu'il sait ?"),
    ).toBeInTheDocument()
    expect(screen.getByText('Enregistré')).toBeInTheDocument()
  })

  it('enregistre seul après une modification, sans bouton', async () => {
    const onSave = monter()
    expect(
      screen.queryByRole('button', { name: /^enregistrer$/i }),
    ).not.toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', { name: 'Renommer la section' }),
    )
    const champ = screen.getByRole('textbox', { name: 'Libellé de la section' })
    await userEvent.clear(champ)
    await userEvent.type(champ, 'Ma maladie{enter}')

    await waitFor(() => expect(onSave).toHaveBeenCalled(), { timeout: 3000 })
    expect(derniereSauvegarde(onSave)[0]?.label).toBe('Ma maladie')
  })

  it('un libellé de question vide n’est pas enregistré, et le dit', async () => {
    const onSave = monter()
    await userEvent.click(screen.getByText('Mécanismes'))
    const detail = screen.getByRole('complementary', {
      name: 'Détail de la question',
    })
    await userEvent.clear(within(detail).getByLabelText('Libellé'))

    expect(
      await screen.findByText('Libellé vide : non enregistré'),
    ).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 1000))
    expect(onSave).not.toHaveBeenCalled()
  })

  it('« Obligatoire » marque la question et part dans le modèle', async () => {
    const onSave = monter()
    await userEvent.click(screen.getByText('Mécanismes'))
    const detail = screen.getByRole('complementary', {
      name: 'Détail de la question',
    })
    await userEvent.click(
      within(detail).getByRole('switch', { name: 'Obligatoire' }),
    )

    const carte = screen.getByRole('region', {
      name: 'Connaissances sur la maladie',
    })
    expect(within(carte).getByText('Obligatoire')).toBeInTheDocument()
    await waitFor(() => expect(onSave).toHaveBeenCalled(), { timeout: 3000 })
    expect(derniereSauvegarde(onSave)[0]?.questions[1]?.required).toBe(true)
  })

  it('glisser une question sur une section du sommaire l’y envoie', async () => {
    const onSave = monter()
    const ligne = screen.getByText('Mécanismes').closest('li') as HTMLElement
    const tabac = within(
      screen.getByRole('navigation', { name: 'Sommaire du modèle' }),
    ).getByRole('button', { name: /Tabac/ })

    fireEvent.dragStart(ligne, { dataTransfer: { effectAllowed: '' } })
    fireEvent.dragOver(tabac)
    fireEvent.drop(tabac)

    await waitFor(() => expect(onSave).toHaveBeenCalled(), { timeout: 3000 })
    const [maladie, tabacApres] = derniereSauvegarde(onSave)
    expect(maladie?.questions.map((q) => q.id)).toEqual(['q1'])
    expect(tabacApres?.questions.map((q) => q.id)).toEqual(['q2'])
  })
})
