import { Button } from '@etepea/ui/button'
import { Card } from '@etepea/ui/card'
import { Surtitre } from '@etepea/ui/surtitre'
import { Tag } from '@etepea/ui/tag'
import { useQuery } from '@tanstack/react-query'
import { CalendarPlus, FileText, Phone, X } from 'lucide-react'

import {
  json,
  type Me,
  type Parcours,
  type PatientDocument,
  type ServiceInfo,
} from '../api'
import { downloadIcs } from '../dates'
import { navigate } from '../router'
import { upcoming, useSeances } from '../seances'
import { Ecran, ErrorText, Lien, Loading } from '../ui'
import { SeanceLigne, SeanceSummary, seanceUrl } from './SeanceCard'
import { ProgrammeSePrepare } from './Vide'

export const PARCOURS_KEY = ['parcours']
export const DOCUMENTS_KEY = ['documents']

export const useParcours = () =>
  useQuery({
    queryKey: PARCOURS_KEY,
    queryFn: () => json<Parcours[]>('/parcours'),
  })
export const useDocuments = () =>
  useQuery({
    queryKey: DOCUMENTS_KEY,
    queryFn: () => json<PatientDocument[]>('/documents'),
  })

export const ServiceContact = ({ service }: { service: ServiceInfo }) => (
  <Card className="flex items-start gap-3">
    <Phone aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
    <div className="flex flex-col gap-0.5">
      <p className="font-semibold">{service.name}</p>
      {service.phone && (
        <a
          className="font-bold text-base confort:text-[19px] text-primary"
          href={`tel:${service.phone.replace(/\s/g, '')}`}
        >
          {service.phone}
        </a>
      )}
      {service.hours && <p className="text-text-light">{service.hours}</p>}
    </div>
  </Card>
)

const Progression = ({ p }: { p: Parcours }) => {
  const faites = p.seances.filter((s) => s.etat === 'faite').length
  const total = p.seances.length
  return (
    <div className="flex flex-col gap-2">
      <p className="font-bold text-lg confort:text-[22px]">
        {faites} atelier{faites > 1 ? 's' : ''} sur {total}
      </p>
      <div
        aria-label={`${faites} ateliers faits sur ${total}`}
        aria-valuemax={total}
        aria-valuemin={0}
        aria-valuenow={faites}
        className="h-2.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
      >
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${total ? (faites / total) * 100 : 0}%` }}
        />
      </div>
    </div>
  )
}

export { Progression }

const Cote = ({ services }: { services: ServiceInfo[] }) => {
  const parcours = useParcours()
  const documents = useDocuments()
  const nouveaux = documents.data?.filter((d) => !d.readAt) ?? []
  const premier = parcours.data?.[0]
  // Nouveau patient : rien encore à suivre, on montre qui appeler (maquette 38h).
  const debut = parcours.data?.length === 0 && documents.data?.length === 0

  return (
    <div className="flex flex-col gap-4">
      {debut && services.map((s) => <ServiceContact key={s.id} service={s} />)}
      {debut && (
        <Card className="flex items-center gap-3">
          <FileText aria-hidden className="size-5 shrink-0 text-primary" />
          <span className="flex flex-col">
            <span className="font-semibold">Aucun document</span>
            <span className="text-[13px] text-text-light confort:text-[15px]">
              Ils arriveront ici quand l’équipe les partagera.
            </span>
          </span>
        </Card>
      )}
      {premier && (
        <Lien className="block" to="/parcours">
          <Card className="flex flex-col gap-3 hover:border-primary/40">
            <Surtitre>Mon parcours</Surtitre>
            <Progression p={premier} />
            <p className="text-[13px] confort:text-[15px] text-text-light">
              Compté sur vos présences
            </p>
          </Card>
        </Lien>
      )}
      {nouveaux.map((d) => (
        <Lien className="block" key={`${d.serviceId}-${d.id}`} to="/documents">
          <Card className="flex items-center gap-3 hover:border-primary/40">
            <FileText
              aria-hidden
              className="size-5 confort:size-6 shrink-0 text-primary"
            />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-semibold">{d.title}</span>
              <span className="text-[13px] confort:text-[15px] text-text-light">
                Nouveau document
              </span>
            </span>
            <Tag ton="info">Nouveau</Tag>
          </Card>
        </Lien>
      ))}
    </div>
  )
}

export const Home = ({ me }: { me: Me }) => {
  const seances = useSeances()
  const [next, ...ensuite] = seances.data ? upcoming(seances.data) : []

  return (
    <Ecran titre={`Bonjour ${me.proche?.name.split(' ')[0] ?? me.firstName}`}>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          {(seances.isPending || next) && (
            <Surtitre as="h2">Prochaine séance</Surtitre>
          )}
          {seances.isPending && <Loading />}
          <ErrorText error={seances.error} />
          {seances.data && !next && <ProgrammeSePrepare />}
          {next && (
            <Card className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <SeanceSummary seance={next} />
              <div className="grid grid-cols-2 gap-3 md:flex md:w-64 md:flex-col">
                <Button onClick={() => downloadIcs(next)} variant="gradient">
                  <CalendarPlus aria-hidden className="size-5" />
                  Calendrier
                </Button>
                {next.canAnnounceAbsence && (
                  <Button
                    onClick={() => navigate(`${seanceUrl(next)}?absent`)}
                    variant="destructive-outline"
                  >
                    <X aria-hidden className="size-5" />
                    Je serai absent
                  </Button>
                )}
              </div>
            </Card>
          )}
          {ensuite.length > 0 && (
            <Card className="flex flex-col gap-1">
              <h2 className="m-0 mb-1 font-bold text-base confort:text-[19px]">
                Ensuite
              </h2>
              {ensuite.slice(0, 3).map((s) => (
                <SeanceLigne key={`${s.serviceId}-${s.id}`} seance={s} />
              ))}
              {ensuite.length > 3 && (
                <Lien
                  className="px-2 pt-2 font-semibold text-primary"
                  to="/agenda"
                >
                  Voir toutes mes séances
                </Lien>
              )}
            </Card>
          )}
        </div>
        <Cote services={me.services} />
      </div>
    </Ecran>
  )
}
