import { frontUrlFor } from '../../../main/utils/front-url'

const config = {
  frontUrl: 'https://app.etepea.fr',
  corsOrigin: 'https://app.etepea.fr, https://medisync.cepta.fr',
}

describe('frontUrlFor', () => {
  it("reprend l'origine de la requête si elle est autorisée", () => {
    expect(frontUrlFor(config, 'https://medisync.cepta.fr')).toBe(
      'https://medisync.cepta.fr',
    )
  })

  it('retombe sur FRONT_URL pour une origine inconnue ou absente', () => {
    expect(frontUrlFor(config, 'https://evil.example')).toBe(config.frontUrl)
    expect(frontUrlFor(config, undefined)).toBe(config.frontUrl)
    expect(
      frontUrlFor(
        { ...config, corsOrigin: undefined },
        'https://medisync.cepta.fr',
      ),
    ).toBe(config.frontUrl)
  })
})
