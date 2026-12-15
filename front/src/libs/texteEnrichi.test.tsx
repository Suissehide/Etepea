import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { TexteEnrichi, texteVisible } from './texteEnrichi.tsx'

describe('texte enrichi des infos du service', () => {
  it('rend gras, italique, liens et sauts de ligne', () => {
    const { container } = render(
      <TexteEnrichi
        texte={'Salle 4\n**poste 41020**, *urgent* [aide](https://a.fr)'}
      />,
    )
    expect(container.innerHTML).toBe(
      'Salle 4<br><b>poste 41020</b>, <i>urgent</i> <a href="https://a.fr" target="_blank" rel="noopener noreferrer" class="text-primary underline">aide</a>',
    )
  })

  it('ne fait pas un lien d une adresse javascript', () => {
    const { container } = render(
      <TexteEnrichi texte="[clic](javascript:alert(1))" />,
    )
    expect(container.querySelector('a')).toBeNull()
  })

  it('colore le texte d une couleur hexadécimale, balisage compris', () => {
    const { container } = render(
      <TexteEnrichi texte="{#dc2626:**urgent**} {red:non}" />,
    )
    expect(container.innerHTML).toBe(
      '<span style="color: rgb(220, 38, 38);"><b>urgent</b></span> {red:non}',
    )
  })

  it('colore aussi dans du gras ou de l italique', () => {
    const { container } = render(
      <TexteEnrichi texte="*{#be185d:Contactez:}* **{#059669:ok}**" />,
    )
    expect(container.innerHTML).toBe(
      '<i><span style="color: rgb(190, 24, 93);">Contactez:</span></i> <b><span style="color: rgb(5, 150, 105);">ok</span></b>',
    )
  })

  it('garde l italique autour d une couleur qui contient du gras', () => {
    const { container } = render(
      <TexteEnrichi texte="*{#2563eb:**Contactez**}* le poste" />,
    )
    expect(container.innerHTML).toBe(
      '<i><span style="color: rgb(37, 99, 235);"><b>Contactez</b></span></i> le poste',
    )
  })

  it('compte le texte visible, sans balisage ni adresse', () => {
    expect(texteVisible('**ab** *c* [de](https://x.fr) {#059669:f}')).toBe(
      'ab c de f',
    )
  })
})
