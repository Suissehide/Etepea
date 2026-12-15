import { Button } from '@etepea/ui/button'
import { cn } from '@etepea/ui/cn'
import { Link } from '@tanstack/react-router'
import { Mail, MessageSquareTextIcon, Plus } from 'lucide-react'
import { useState } from 'react'

import { useCan } from '../../../hooks/useCan.ts'
import type { DaySlotRow } from '../../../libs/utils.ts'
import { useConvocationSentMutation } from '../../../queries/useAppointment.ts'
import { useAuthStore } from '../../../store/useAuthStore.ts'
import { Etiquette, type TonEtiquette } from '../../table/etiquette.tsx'
import {
  TooltipContent,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from '../../ui/tooltip.tsx'
import { ClosedBadge } from '../closedBadge.tsx'
import { Tronque } from './tronque.tsx'

function ConvocationToggle({
  appointmentID,
  appointmentPatientID,
  convocationSent,
  patientName,
}: {
  appointmentID: string
  appointmentPatientID: string
  convocationSent: boolean
  patientName: string
}) {
  const { mutate, isPending, variables } = useConvocationSentMutation()
  const canWrite = useCan('appointment:write')
  // Valeur envoyée affichée pendant l'enregistrement, pour que le bouton réagisse tout de suite.
  const sent = isPending ? !!variables?.convocationSent : convocationSent

  return (
    <Button
      type="button"
      variant="icon"
      size="icon-sm"
      aria-label={`Convocation envoyée à ${patientName}`}
      aria-pressed={sent}
      title={sent ? 'Convocation envoyée' : 'Convocation non envoyée'}
      disabled={isPending || !canWrite}
      onClick={() =>
        mutate({
          appointmentID,
          appointmentPatientID,
          convocationSent: !sent,
        })
      }
      // Lecture seule : l'état reste lisible, pas grisé.
      className={cn(
        'shrink-0 h-5 w-5 p-0.5 disabled:opacity-100 disabled:cursor-default',
        sent && 'bg-primary hover:bg-primary/90 disabled:hover:bg-primary',
      )}
    >
      <Mail
        className={cn('w-3.5 h-3.5', sent ? 'text-white' : 'text-border-dark')}
      />
    </Button>
  )
}

const MAX_VISIBLE_PATIENTS = 5

export const TON_PRESENCE: Record<string, TonEtiquette> = {
  yes: 'succes',
  no: 'rose',
}

// Survol des étiquettes-liens, dans la teinte de leur présence.
export const HOVER: Partial<Record<TonEtiquette, string>> = {
  primaire: 'hover:bg-primary/20',
  succes: 'hover:bg-green-100',
  rose: 'hover:bg-pink-100',
}

function Libre({ closed }: { closed: DaySlotRow['closed'] }) {
  return closed ? (
    <ClosedBadge reason={closed} />
  ) : (
    <span className="text-text-light">Libre</span>
  )
}

type PatientCellProps = {
  row: DaySlotRow
  onAddPatient: (row: DaySlotRow) => void
}

export default function PatientCell({ row, onAddPatient }: PatientCellProps) {
  const [expanded, setExpanded] = useState(false)
  // La fiche patient vit sous /e/:establishmentId/s/:serviceId : le contexte
  // vient du store, pose par le layout de service avant que cet ecran (agenda)
  // ne puisse se rendre.
  const context = useAuthStore((state) => state.context)
  const canWrite = useCan('appointment:write')

  const { patients } = row

  // Rendez-vous collectif existant : on gère ses patients ; sinon on en crée un.
  const canManage = !!row.appointmentId && !row.isIndividual && canWrite
  const addButton = (canManage || row.canBook) && (
    <Button
      variant="outline"
      size="icon-sm"
      aria-label={canManage ? 'Gérer les patients' : 'Prendre un rendez-vous'}
      className="shrink-0"
      onClick={() => onAddPatient(row)}
    >
      <Plus className="w-3 h-3" />
    </Button>
  )

  const libre = <Libre closed={row.closed} />

  if (row.kind === 'free') {
    return row.canBook ? (
      <Button variant="outline" size="sm" onClick={() => onAddPatient(row)}>
        <Plus className="w-3 h-3" />
        Prendre un rendez-vous
      </Button>
    ) : (
      libre
    )
  }

  if (patients.length === 0) {
    return addButton || (row.closed ? libre : '—')
  }

  const hidden = patients.length - MAX_VISIBLE_PATIENTS
  const visible = expanded ? patients : patients.slice(0, MAX_VISIBLE_PATIENTS)

  return (
    <div
      className="flex items-start gap-1"
      data-multiligne={patients.length > 1 || undefined}
    >
      <div className="flex flex-col items-start gap-1">
        {visible.map((appointmentPatient) => (
          <Tronque
            key={appointmentPatient.patient.id}
            className="flex shrink-0 items-center gap-1"
            texte={`${appointmentPatient.patient.lastName} ${appointmentPatient.patient.firstName}`}
          >
            {appointmentPatient.id && (
              <ConvocationToggle
                appointmentID={appointmentPatient.appointmentId}
                appointmentPatientID={appointmentPatient.id}
                convocationSent={!!appointmentPatient.convocationSent}
                patientName={`${appointmentPatient.patient.lastName} ${appointmentPatient.patient.firstName}`}
              />
            )}
            {context?.serviceId ? (
              <Etiquette
                asChild
                ton={TON_PRESENCE[appointmentPatient.status ?? '']}
                className={
                  HOVER[
                    TON_PRESENCE[appointmentPatient.status ?? ''] ?? 'primaire'
                  ]
                }
              >
                <Link
                  to="/e/$establishmentId/s/$serviceId/patient/$patientID"
                  params={{
                    establishmentId: context.establishmentId,
                    serviceId: context.serviceId,
                    patientID: appointmentPatient.patient.id,
                  }}
                >
                  {appointmentPatient.patient.lastName}{' '}
                  {appointmentPatient.patient.firstName}
                </Link>
              </Etiquette>
            ) : (
              <Etiquette ton={TON_PRESENCE[appointmentPatient.status ?? '']}>
                {appointmentPatient.patient.lastName}{' '}
                {appointmentPatient.patient.firstName}
              </Etiquette>
            )}
            {appointmentPatient.transmissionNotes && (
              <TooltipProvider>
                <TooltipRoot>
                  <TooltipTrigger asChild>
                    <MessageSquareTextIcon
                      className="h-3.5 w-3.5 shrink-0 text-text-light"
                      aria-label="Notes de transmission"
                    />
                  </TooltipTrigger>
                  <TooltipContent className="whitespace-pre-wrap">
                    {appointmentPatient.transmissionNotes}
                  </TooltipContent>
                </TooltipRoot>
              </TooltipProvider>
            )}
          </Tronque>
        ))}
        {hidden > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-1 text-xs text-primary"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? 'Voir moins' : `Voir plus (${hidden})`}
          </Button>
        )}
      </div>
      {addButton}
    </div>
  )
}
