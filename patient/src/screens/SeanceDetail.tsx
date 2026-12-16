import { Button } from '@etepea/ui/button'
import { Card } from '@etepea/ui/card'
import { EtatVide } from '@etepea/ui/etatVide'
import { TextArea } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import { PopupTeteIcone } from '@etepea/ui/pastilleIcone'
import { Popup, PopupBody, PopupContent, PopupFooter } from '@etepea/ui/popup'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, Check, MapPin, Phone, Send, X } from 'lucide-react'
import { useState } from 'react'

import { ApiError, type Me, post, type Seance, type ServiceInfo } from '../api'
import { day, downloadIcs, hours, realDate } from '../dates'
import { SEANCES_KEY, useSeances } from '../seances'
import { Ecran, ErrorText, Lien, Loading } from '../ui'
import { ServiceContact } from './Home'

const absenceMessage = (error: unknown) =>
  error instanceof ApiError && error.status === 409
    ? 'Il est trop tard pour signaler cette absence ici. Appelez votre équipe de soins.'
    : "Votre absence n'a pas pu être envoyée. Réessayez."

const AbsencePopup = ({
  seance,
  open,
  onOpenChange,
  onDone,
}: {
  seance: Seance
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: () => void
}) => {
  const [note, setNote] = useState('')
  const queryClient = useQueryClient()
  const announce = useMutation({
    meta: { inline: true },
    mutationFn: () =>
      post<Seance>(`/appointments/${encodeURIComponent(seance.id)}/absence`, {
        serviceId: seance.serviceId,
        note: note.trim() || null,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: SEANCES_KEY })
      onDone()
    },
  })

  return (
    <Popup modal onOpenChange={onOpenChange} open={open}>
      <PopupContent aria-describedby={undefined}>
        <PopupTeteIcone
          description={`${day(seance.startDate)}, ${hours(seance)}`}
          icone={X}
          titre="Je serai absent"
          ton="danger"
        />
        <PopupBody className="flex flex-col gap-3">
          <p className="m-0">
            Votre équipe de soins sera prévenue. Vous pouvez lui laisser un mot
            si vous le souhaitez.
          </p>
          <Label htmlFor="note-absence">
            Un mot pour l'équipe (facultatif)
          </Label>
          <TextArea
            id="note-absence"
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            value={note}
          />
          <ErrorText
            error={announce.error && new Error(absenceMessage(announce.error))}
          />
        </PopupBody>
        <PopupFooter>
          <Button onClick={() => onOpenChange(false)} variant="ghost">
            Annuler
          </Button>
          <Button
            isLoading={announce.isPending}
            onClick={() => announce.mutate()}
          >
            <Send aria-hidden className="size-5" />
            Prévenir le service
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}

const Prevenu = ({
  seance,
  service,
}: {
  seance: Seance
  service?: ServiceInfo
}) => (
  <div className="mx-auto flex max-w-lg flex-col items-center gap-5 pt-6 text-center">
    <span className="flex size-20 items-center justify-center rounded-full bg-green-100 text-termine">
      <Check aria-hidden className="size-10" strokeWidth={2.5} />
    </span>
    <h1 className="m-0 font-bold text-xl confort:text-[26px]">
      Le service est prévenu
    </h1>
    <p className="m-0">
      Votre absence du{' '}
      <strong>
        {day(seance.startDate).toLowerCase()} à {hours(seance).split(' – ')[0]}
      </strong>{' '}
      est notée. L'équipe vous proposera une autre date si besoin.
    </p>
    {service && <ServiceContact service={service} />}
    <Lien className="font-semibold text-primary" to="/agenda">
      Retour à l'agenda
    </Lien>
  </div>
)

const Detail = ({
  seance,
  service,
  onAbsent,
}: {
  seance: Seance
  service?: ServiceInfo
  onAbsent: () => void
}) => (
  <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        {seance.location && (
          <p className="m-0 flex items-center gap-2">
            <MapPin aria-hidden className="size-5 shrink-0 text-text-light" />
            {seance.location}
          </p>
        )}
        <p className="m-0 text-text-light">
          {seance.isIndividual ? 'Séance individuelle' : 'Séance en groupe'}
        </p>
      </Card>
      {seance.absenceAnnouncedAt && (
        <Card>
          Vous avez signalé votre absence le{' '}
          {realDate(seance.absenceAnnouncedAt)}.
        </Card>
      )}
      <div className="grid grid-cols-2 gap-3 md:flex">
        <Button onClick={() => downloadIcs(seance)} variant="gradient">
          <CalendarPlus aria-hidden className="size-5" />
          Calendrier
        </Button>
        {!seance.absenceAnnouncedAt && seance.canAnnounceAbsence && (
          <Button onClick={onAbsent} variant="destructive-outline">
            <X aria-hidden className="size-5" />
            Je serai absent
          </Button>
        )}
      </div>
      {!(seance.absenceAnnouncedAt || seance.canAnnounceAbsence) && (
        <Card className="flex items-start gap-3 border-a-saisir/40 bg-a-saisir-fond">
          <Phone
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-a-saisir-texte"
          />
          <p className="m-0 text-a-saisir-texte">
            {service
              ? `Pour cette séance, prévenez votre équipe par téléphone au moins ${service.absenceDelayHours} heures avant.`
              : 'Pour cette séance, prévenez votre équipe par téléphone.'}
          </p>
        </Card>
      )}
    </div>
    {service && <ServiceContact service={service} />}
  </div>
)

export const SeanceDetail = ({ id, me }: { id: string; me: Me }) => {
  const seances = useSeances()
  const [absent, setAbsent] = useState(() =>
    new URLSearchParams(window.location.search).has('absent'),
  )
  const [done, setDone] = useState(false)
  const seance = seances.data?.find((s) => s.id === id)
  const service = me.services.find((s) => s.id === seance?.serviceId)

  if (done && seance) {
    return <Prevenu seance={seance} service={service} />
  }
  return (
    <Ecran
      retour={{ to: '/agenda', label: 'Agenda' }}
      surtitre={seance && `${day(seance.startDate)}, ${hours(seance)}`}
      titre={seance?.title ?? 'Séance'}
    >
      {seances.isPending && <Loading />}
      <ErrorText error={seances.error} />
      {seances.data && !seance && (
        <Card>
          <EtatVide>Cette séance n'est plus dans votre agenda.</EtatVide>
        </Card>
      )}
      {seance && (
        <>
          <Detail
            onAbsent={() => setAbsent(true)}
            seance={seance}
            service={service}
          />
          {seance.canAnnounceAbsence && !seance.absenceAnnouncedAt && (
            <AbsencePopup
              onDone={() => {
                setAbsent(false)
                setDone(true)
              }}
              onOpenChange={setAbsent}
              open={absent}
              seance={seance}
            />
          )}
        </>
      )}
    </Ecran>
  )
}
