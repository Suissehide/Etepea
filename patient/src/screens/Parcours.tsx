import { Card } from '@etepea/ui/card'
import { EtatVide } from '@etepea/ui/etatVide'
import { Surtitre } from '@etepea/ui/surtitre'
import { Tag, type TonTag } from '@etepea/ui/tag'
import { FileText } from 'lucide-react'

import type { Parcours as ParcoursT } from '../api'
import { day, realDate, time } from '../dates'
import { Ecran, ErrorText, Lien, Loading } from '../ui'
import { Progression, useDocuments, useParcours } from './Home'

const ETAT: Record<ParcoursT['seances'][number]['etat'], [string, TonTag]> = {
  faite: ['Fait', 'succes'],
  a_venir: ['À venir', 'info'],
  manquee: ['Manqué', 'danger'],
  passee: ['Passé', 'neutre'],
}

const STATUT: Record<string, [string, TonTag]> = {
  en_cours: ['En cours', 'info'],
  atteint: ['Atteint', 'succes'],
}

const Service = ({ p }: { p: ParcoursT }) => {
  const prochaine = p.seances.find((s) => s.etat === 'a_venir')
  const passes = p.seances.filter((s) => s.etat !== 'a_venir').reverse()

  return (
    <section className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <Surtitre>{p.serviceName}</Surtitre>
        <Progression p={p} />
        <p className="m-0 text-text-light">
          Compté sur vos présences.
          {prochaine &&
            ` Prochain : ${day(prochaine.startDate)} à ${time(prochaine.startDate)}, ${prochaine.title}.`}
        </p>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-1 self-start">
          <h2 className="m-0 mb-1 font-bold text-base confort:text-[19px]">
            Mes ateliers
          </h2>
          {passes.length === 0 && (
            <EtatVide>Vos ateliers passés apparaîtront ici.</EtatVide>
          )}
          {passes.map((s) => (
            <div
              className="flex items-center gap-3 border-border border-b py-2.5 last:border-0"
              key={`${s.startDate}-${s.title}`}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{s.title}</span>
                <span className="text-[13px] confort:text-[15px] text-text-light">
                  {day(s.startDate)}
                </span>
              </span>
              <Tag ton={ETAT[s.etat][1]}>{ETAT[s.etat][0]}</Tag>
            </div>
          ))}
        </Card>

        {p.objectifs.length > 0 && (
          <Card className="flex flex-col gap-1 self-start">
            <h2 className="m-0 mb-1 font-bold text-base confort:text-[19px]">
              Mes objectifs
            </h2>
            {p.objectifs.map((o) => (
              <div
                className="flex items-start gap-3 border-border border-b py-2.5 last:border-0"
                key={o.texte}
              >
                <span className="flex-1">{o.texte}</span>
                <Tag ton={STATUT[o.statut]?.[1] ?? 'neutre'}>
                  {STATUT[o.statut]?.[0] ?? o.statut}
                </Tag>
              </div>
            ))}
            <p className="m-0 pt-2 text-[13px] confort:text-[15px] text-text-light">
              Fixés avec votre équipe soignante.
            </p>
          </Card>
        )}
      </div>
    </section>
  )
}

export const Parcours = () => {
  const parcours = useParcours()
  const documents = useDocuments()
  const bilans = documents.data?.filter((d) => /bilan/i.test(d.title)) ?? []

  return (
    <Ecran titre="Mon parcours">
      {parcours.isPending && <Loading />}
      <ErrorText error={parcours.error} />
      {parcours.data?.length === 0 && (
        <Card>
          <EtatVide>Aucun parcours en cours pour le moment.</EtatVide>
        </Card>
      )}
      {parcours.data?.map((p) => (
        <Service key={p.serviceId} p={p} />
      ))}
      {bilans.length > 0 && (
        <section className="flex flex-col gap-3">
          <Surtitre as="h2">Mes bilans</Surtitre>
          {bilans.map((d) => (
            <Lien
              className="block"
              key={`${d.serviceId}-${d.id}`}
              to="/documents"
            >
              <Card className="flex items-center gap-3 hover:border-primary/40">
                <FileText
                  aria-hidden
                  className="size-5 confort:size-6 shrink-0 text-primary"
                />
                <span className="flex flex-col">
                  <span className="font-semibold">{d.title}</span>
                  <span className="text-[13px] confort:text-[15px] text-text-light">
                    Partagé le {realDate(d.sharedAt)}
                  </span>
                </span>
              </Card>
            </Lien>
          ))}
        </section>
      )}
    </Ecran>
  )
}
