import type { Me } from '../api'
import { downloadIcs } from '../dates'
import { navigate } from '../router'
import { upcoming, useSeances } from '../seances'
import { Button, Card, ErrorText, Loading, Page } from '../ui'
import { SeanceSummary } from './SeanceCard'

export const ServiceContact = ({ me }: { me: Me }) =>
  me.services
    .filter((s) => s.phone || s.hours)
    .map((s) => (
      <Card key={s.id}>
        <p className="font-semibold">{s.name}</p>
        {s.phone && (
          <a
            className="mt-1 block text-lg text-primary underline"
            href={`tel:${s.phone.replace(/\s/g, '')}`}
          >
            {s.phone}
          </a>
        )}
        {s.hours && <p className="text-muted-foreground">{s.hours}</p>}
      </Card>
    ))

export const Home = ({ me }: { me: Me }) => {
  const seances = useSeances()
  const next = seances.data && upcoming(seances.data)[0]

  return (
    <Page title={`Bonjour ${me.firstName}`}>
      <h2 className="font-semibold text-muted-foreground text-xl">
        Prochaine séance
      </h2>
      {seances.isPending && <Loading />}
      <ErrorText error={seances.error} />
      {seances.data && !next && (
        <Card>Aucune séance prévue pour le moment.</Card>
      )}
      {next && (
        <Card className="flex flex-col gap-4">
          <SeanceSummary seance={next} />
          <Button onClick={() => downloadIcs(next)} variant="secondary">
            Ajouter à mon calendrier
          </Button>
          {next.canAnnounceAbsence && (
            <Button
              onClick={() => navigate(`/seance/${encodeURIComponent(next.id)}`)}
            >
              Je serai absent
            </Button>
          )}
        </Card>
      )}
      <Button onClick={() => navigate('/agenda')} variant="secondary">
        Voir toutes mes séances
      </Button>
      <ServiceContact me={me} />
    </Page>
  )
}
