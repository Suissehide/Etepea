import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleCheck } from 'lucide-react'
import { useState } from 'react'

import { ApiError, type Me, post, type Seance } from '../api'
import { downloadIcs, realDate } from '../dates'
import { navigate } from '../router'
import { SEANCES_KEY, useSeances } from '../seances'
import { Button, Card, ErrorText, inputClass, Loading, Page } from '../ui'
import { ServiceContact } from './Home'
import { SeanceSummary } from './SeanceCard'

const absenceMessage = (error: unknown) =>
  error instanceof ApiError && error.status === 409
    ? 'Il est trop tard pour signaler cette absence ici. Appelez votre équipe de soins.'
    : "Votre absence n'a pas pu être envoyée. Réessayez."

const AbsenceForm = ({
  seance,
  onDone,
}: {
  seance: Seance
  onDone: () => void
}) => {
  const [note, setNote] = useState('')
  const queryClient = useQueryClient()
  const announce = useMutation({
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
    <Card className="flex flex-col gap-4">
      <h2 className="font-semibold text-xl">Je serai absent</h2>
      <p>
        Votre équipe de soins sera prévenue. Vous pouvez préciser la raison si
        vous le souhaitez.
      </p>
      <label className="flex flex-col gap-2 font-medium">
        Raison (facultatif)
        <textarea
          className={`${inputClass} min-h-28 py-3`}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
          value={note}
        />
      </label>
      <ErrorText
        error={announce.error && new Error(absenceMessage(announce.error))}
      />
      <Button disabled={announce.isPending} onClick={() => announce.mutate()}>
        Confirmer mon absence
      </Button>
    </Card>
  )
}

export const SeanceDetail = ({ id, me }: { id: string; me: Me }) => {
  const seances = useSeances()
  const [step, setStep] = useState<'view' | 'form' | 'done'>('view')
  const seance = seances.data?.find((s) => s.id === id)
  const service = me.services.find((s) => s.id === seance?.serviceId)

  if (step === 'done') {
    return (
      <Page title="C'est noté">
        <Card className="flex flex-col items-center gap-3 text-center">
          <CircleCheck aria-hidden className="text-success" size={56} />
          <p className="text-lg">
            Votre équipe de soins a été prévenue de votre absence.
          </p>
        </Card>
        <Button onClick={() => navigate('/')}>Revenir à l'accueil</Button>
      </Page>
    )
  }

  return (
    <Page back="/agenda" title="Séance">
      {seances.isPending && <Loading />}
      <ErrorText error={seances.error} />
      {seances.data && !seance && (
        <Card>Cette séance n'est plus dans votre agenda.</Card>
      )}
      {seance && (
        <>
          <Card className="flex flex-col gap-4">
            <SeanceSummary seance={seance} />
            <Button onClick={() => downloadIcs(seance)} variant="secondary">
              Ajouter à mon calendrier
            </Button>
          </Card>
          {seance.absenceAnnouncedAt && (
            <Card>
              Vous avez signalé votre absence le{' '}
              {realDate(seance.absenceAnnouncedAt)}.
            </Card>
          )}
          {!seance.absenceAnnouncedAt &&
            step === 'view' &&
            seance.canAnnounceAbsence && (
              <Button onClick={() => setStep('form')} variant="danger">
                Je serai absent
              </Button>
            )}
          {!seance.absenceAnnouncedAt && step === 'form' && (
            <AbsenceForm onDone={() => setStep('done')} seance={seance} />
          )}
          {!(seance.absenceAnnouncedAt || seance.canAnnounceAbsence) && (
            <Card>
              {service
                ? `Pour cette séance, prévenez votre équipe par téléphone au moins ${service.absenceDelayHours} heures avant.`
                : 'Pour cette séance, prévenez votre équipe par téléphone.'}
            </Card>
          )}
          <ServiceContact me={{ ...me, services: service ? [service] : [] }} />
        </>
      )}
    </Page>
  )
}
