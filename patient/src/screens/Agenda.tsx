import { Card } from '@etepea/ui/card'
import { EtatVide } from '@etepea/ui/etatVide'
import { Surtitre } from '@etepea/ui/surtitre'

import type { Seance } from '../api'
import { parisNowAsUtc, upcoming, useSeances } from '../seances'
import { Ecran, ErrorText, Loading } from '../ui'
import { SeanceLink } from './SeanceCard'

const JOUR = 86_400_000

// Lundi 0 h de la semaine, dans la même lecture « Paris écrit en UTC » que les séances.
const lundi = (t: number) => {
  const d = new Date(t)
  return Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate() - ((d.getUTCDay() + 6) % 7),
  )
}

const GROUPES = ['Cette semaine', 'Semaine prochaine', 'Plus tard']

const parSemaine = (seances: Seance[]) => {
  const debut = lundi(parisNowAsUtc())
  const groupes: Seance[][] = [[], [], []]
  for (const s of seances) {
    const semaines = Math.round(
      (lundi(new Date(s.startDate).getTime()) - debut) / (7 * JOUR),
    )
    groupes[Math.min(Math.max(semaines, 0), 2)]?.push(s)
  }
  return groupes
}

export const Agenda = () => {
  const seances = useSeances()
  const groupes = seances.data ? parSemaine(upcoming(seances.data)) : []

  return (
    <Ecran titre="Mon agenda">
      {seances.isPending && <Loading />}
      <ErrorText error={seances.error} />
      {groupes.every((g) => g.length === 0) && seances.data && (
        <Card>
          <EtatVide>Aucune séance prévue pour le moment.</EtatVide>
        </Card>
      )}
      {groupes.map(
        (liste, i) =>
          liste.length > 0 && (
            <section className="flex flex-col gap-3" key={GROUPES[i]}>
              <Surtitre as="h2">{GROUPES[i]}</Surtitre>
              <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-2">
                {liste.map((s) => (
                  <li key={`${s.serviceId}-${s.id}`}>
                    <SeanceLink seance={s} />
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
    </Ecran>
  )
}
