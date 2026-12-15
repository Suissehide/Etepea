import { useQuery } from '@tanstack/react-query'

import { json, type Parcours as ParcoursT, type PatientDocument } from '../api'
import { day, realDate, time } from '../dates'
import { navigate } from '../router'
import { Card, ErrorText, Loading, Page } from '../ui'

const ETAT = {
  faite: { label: 'Fait', className: 'bg-green-100 text-green-800' },
  a_venir: { label: 'À venir', className: 'bg-muted text-foreground' },
  manquee: { label: 'Manqué', className: 'bg-red-100 text-red-800' },
  passee: { label: 'Passé', className: 'bg-muted text-muted-foreground' },
}

const STATUT: Record<string, string> = {
  en_cours: 'En cours',
  atteint: 'Atteint',
}

const Service = ({ p }: { p: ParcoursT }) => {
  const faites = p.seances.filter((s) => s.etat === 'faite').length
  const prochaine = p.seances.find((s) => s.etat === 'a_venir')
  const recentes = [...p.seances].reverse()

  return (
    <>
      <Card className="flex flex-col gap-3">
        <p className="font-semibold text-muted-foreground">{p.serviceName}</p>
        <p className="font-bold text-2xl">
          {faites} atelier{faites > 1 ? 's' : ''} sur {p.seances.length}
        </p>
        <div aria-hidden className="h-3 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary"
            style={{
              width: `${p.seances.length ? (faites / p.seances.length) * 100 : 0}%`,
            }}
          />
        </div>
        <p className="text-muted-foreground">
          Compté sur vos présences.
          {prochaine &&
            ` Prochain : ${day(prochaine.startDate)} à ${time(prochaine.startDate)}, ${prochaine.title}.`}
        </p>
      </Card>

      {recentes.length > 0 && (
        <>
          <h2 className="font-semibold text-muted-foreground text-xl">
            Ateliers
          </h2>
          <ul className="flex flex-col gap-2">
            {recentes.map((s) => (
              <li
                className="flex items-center gap-3 rounded-2xl border border-border bg-white p-4"
                key={`${s.startDate}-${s.title}`}
              >
                <span className="flex flex-1 flex-col">
                  <span className="font-semibold text-lg">{s.title}</span>
                  <span className="text-muted-foreground">
                    {day(s.startDate)}
                  </span>
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-sm ${ETAT[s.etat].className}`}
                >
                  {ETAT[s.etat].label}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {p.objectifs.length > 0 && (
        <>
          <h2 className="font-semibold text-muted-foreground text-xl">
            Mes objectifs
          </h2>
          <Card className="flex flex-col gap-3">
            {p.objectifs.map((o) => (
              <div className="flex items-start gap-3" key={o.texte}>
                <span className="flex-1 text-lg">{o.texte}</span>
                <span className="rounded-full bg-muted px-3 py-1 text-sm">
                  {STATUT[o.statut] ?? o.statut}
                </span>
              </div>
            ))}
            <p className="text-muted-foreground">
              Fixés avec votre équipe soignante.
            </p>
          </Card>
        </>
      )}
    </>
  )
}

export const Parcours = () => {
  const parcours = useQuery({
    queryKey: ['parcours'],
    queryFn: () => json<ParcoursT[]>('/parcours'),
  })
  const documents = useQuery({
    queryKey: ['documents'],
    queryFn: () => json<PatientDocument[]>('/documents'),
  })
  const bilans = documents.data?.filter((d) => /bilan/i.test(d.title)) ?? []

  return (
    <Page title="Mon parcours">
      {parcours.isPending && <Loading />}
      <ErrorText error={parcours.error} />
      {parcours.data?.length === 0 && (
        <Card>Aucun parcours en cours pour le moment.</Card>
      )}
      {parcours.data?.map((p) => (
        <Service key={p.serviceId} p={p} />
      ))}
      {bilans.length > 0 && (
        <>
          <h2 className="font-semibold text-muted-foreground text-xl">
            Mes bilans
          </h2>
          <ul className="flex flex-col gap-2">
            {bilans.map((d) => (
              <li key={`${d.serviceId}-${d.id}`}>
                <button
                  className="flex w-full flex-col rounded-2xl border border-border bg-white p-4 text-left active:bg-muted"
                  onClick={() => navigate('/documents')}
                  type="button"
                >
                  <span className="font-semibold text-lg">{d.title}</span>
                  <span className="text-muted-foreground">
                    {realDate(d.sharedAt)}, partagé par le service
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  )
}
