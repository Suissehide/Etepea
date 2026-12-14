import { upcoming, useSeances } from '../seances'
import { Card, ErrorText, Loading, Page } from '../ui'
import { SeanceLink } from './SeanceCard'

export const Agenda = () => {
  const seances = useSeances()
  const list = seances.data ? upcoming(seances.data) : []

  return (
    <Page title="Mes séances">
      {seances.isPending && <Loading />}
      <ErrorText error={seances.error} />
      {seances.data && list.length === 0 && (
        <Card>Aucune séance prévue pour le moment.</Card>
      )}
      <ul className="flex flex-col gap-3">
        {list.map((s) => (
          <li key={`${s.serviceId}-${s.id}`}>
            <SeanceLink seance={s} />
          </li>
        ))}
      </ul>
    </Page>
  )
}
