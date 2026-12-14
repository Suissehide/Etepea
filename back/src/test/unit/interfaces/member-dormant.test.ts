import { projectMember } from '../../../main/interfaces/http/fastify/schemas/members.schema'

const ligne = (lastLoginAt: Date | null) => ({
  user: { id: 'u1', lastLoginAt },
})

const ilYa = (mois: number) => {
  const date = new Date()
  date.setMonth(date.getMonth() - mois)
  return date
}

describe('compte inactif (MDS-60)', () => {
  it('dormant au-delà de 6 mois sans connexion, jamais pour un compte jamais connecté', () => {
    const liens = new Map()
    expect(projectMember(ligne(ilYa(7)), liens).user.dormant).toBe(true)
    expect(projectMember(ligne(ilYa(5)), liens).user.dormant).toBe(false)
    expect(projectMember(ligne(null), liens).user.dormant).toBe(false)
  })

  it('ne laisse pas sortir la date de dernière connexion', () => {
    expect(projectMember(ligne(ilYa(7)), new Map()).user).not.toHaveProperty(
      'lastLoginAt',
    )
  })
})
