import { Button } from '@etepea/ui/button'
import { cn } from '@etepea/ui/cn'
import { Input, TextArea } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@etepea/ui/toggleGroup'
import {
  TooltipContent,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from '@etepea/ui/tooltip'
import {
  ChevronDown,
  ChevronUp,
  EyeIcon,
  FileText,
  Mail,
  UserX,
  X,
} from 'lucide-react'

import { SEGMENT, SEGMENTS } from '../Calendar/barreCalendrier.tsx'
import { PastillePresence } from '../pastillePresence.tsx'

export type AppointmentPatientValue = {
  id?: string
  accompanying: string
  status: string
  rejectionReason: string
  transmissionNotes: string
  convocationSent: boolean
  patientID: string
}

// Valeur du choix « non renseigné » : un ToggleGroup ne porte pas de valeur vide.
const NEUTRE = 'none'

// Un choix Oui / Non qui garde son état neutre (« — ») : vide en base tant que rien n'est saisi.
function TroisEtats({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string
  value: string
  options: { value: string; label: string; on?: string }[]
  disabled?: boolean
  onChange: (value: string) => void
}) {
  return (
    <ToggleGroup
      aria-label={label}
      className={SEGMENTS}
      value={value || NEUTRE}
      disabled={disabled}
      onValueChange={(v) => v && onChange(v === NEUTRE ? '' : v)}
    >
      {[{ value: NEUTRE, label: '—', on: '' }, ...options].map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          aria-label={o.value === NEUTRE ? 'Non renseigné' : o.label}
          // Même graisse sélectionné ou non : un passage en gras ferait bouger les boutons.
          className={cn(
            SEGMENT,
            'h-6.5 px-2 text-xs font-medium data-[state=on]:font-medium',
            o.on,
          )}
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

const PRESENCE = [
  {
    value: 'yes',
    label: 'Venu',
    on: 'data-[state=on]:bg-[#dcfce7] data-[state=on]:text-[#166534]',
  },
  {
    value: 'no',
    label: 'Non venu',
    on: 'data-[state=on]:bg-[#fee2e2] data-[state=on]:text-[#991b1b]',
  },
]
const OUI_NON = [
  { value: 'yes', label: 'Oui' },
  { value: 'no', label: 'Non' },
]

type Props = {
  index: number
  value: AppointmentPatientValue
  lastName?: string
  firstName?: string
  // Le patient a prévenu depuis son espace qu'il ne viendra pas.
  absenceAnnoncee?: { note: string | null }
  canWrite: boolean
  expanded: boolean
  onToggle: () => void
  onChange: (patch: Partial<AppointmentPatientValue>) => void
  onOpenPatient: () => void
  onRemove: () => void
}

// Sous le nom : le patient a prévenu depuis son espace, avec son motif s'il en a donné un.
function AbsenceAnnoncee({ note }: { note: string | null }) {
  return (
    <span
      className="flex items-center gap-1 truncate text-[12px] text-amber-700"
      title={note ?? undefined}
    >
      <UserX aria-hidden className="size-3 shrink-0" />
      Absence annoncée{note ? ` : « ${note} »` : ''}
    </span>
  )
}

// Une ligne patient de la fiche rendez-vous (maquette 28b) : présence en trois états et
// convocation sur la ligne ; accompagnant, raison de refus et notes en dépliant.
export function AppointmentPatientRow({
  index,
  value,
  lastName,
  firstName,
  absenceAnnoncee,
  canWrite,
  expanded,
  onToggle,
  onChange,
  onOpenPatient,
  onRemove,
}: Props) {
  return (
    <div
      className={cn(
        'rounded-md px-1.5 border-b border-muted',
        expanded && 'bg-surface-douce',
      )}
    >
      <div className="flex items-center gap-1.5 py-1">
        <PastillePresence status={value.status} />
        {/* La fiche s'ouvre par l'œil ; le nom déplie la ligne. */}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="flex-1 min-w-0 text-left text-sm cursor-pointer hover:text-primary"
        >
          <span className="block truncate">
            <span className="font-semibold">{lastName}</span> {firstName}
          </span>
          {absenceAnnoncee && <AbsenceAnnoncee note={absenceAnnoncee.note} />}
        </button>
        {value.transmissionNotes && (
          <TooltipProvider>
            <TooltipRoot>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Note de transmission"
                  className="shrink-0 rounded p-0.5 text-primary"
                >
                  <FileText className="w-3.5 h-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="whitespace-pre-wrap">
                {value.transmissionNotes}
              </TooltipContent>
            </TooltipRoot>
          </TooltipProvider>
        )}
        <TroisEtats
          label="Présence"
          value={value.status}
          options={PRESENCE}
          disabled={!canWrite}
          onChange={(status) => onChange({ status })}
        />
        <Button
          type="button"
          variant="icon"
          size="icon-sm"
          aria-label="Convocation envoyée"
          aria-pressed={value.convocationSent}
          title={
            value.convocationSent
              ? 'Convocation envoyée'
              : 'Convocation non envoyée'
          }
          disabled={!canWrite}
          onClick={() => onChange({ convocationSent: !value.convocationSent })}
          className={cn(
            value.convocationSent && 'bg-primary/10 hover:bg-primary/20',
          )}
        >
          <Mail
            className={cn(
              'w-3.5 h-3.5',
              value.convocationSent ? 'text-primary' : 'text-border-dark',
            )}
          />
        </Button>
        <Button
          type="button"
          variant="icon"
          size="icon-sm"
          aria-label={expanded ? 'Replier' : 'Déplier'}
          aria-expanded={expanded}
          onClick={onToggle}
        >
          {expanded ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </Button>
        <Button
          type="button"
          variant="icon"
          size="icon-sm"
          aria-label="Voir le patient"
          title="Voir la fiche patient"
          onClick={onOpenPatient}
        >
          <EyeIcon className="w-4 h-4 text-primary" />
        </Button>
        {canWrite && (
          <Button
            type="button"
            variant="icon-danger"
            size="icon-sm"
            aria-label="Retirer le patient"
            title="Retirer le patient"
            onClick={onRemove}
          >
            <X className="w-4 h-4" />
          </Button>
        )}
      </div>

      {expanded && (
        <fieldset
          disabled={!canWrite}
          className="flex flex-col gap-2 pb-2.5 pt-1 pl-4"
        >
          <div className="flex items-center gap-3">
            <span className="w-28 shrink-0 text-xs text-text-light">
              Accompagnant
            </span>
            <TroisEtats
              label="Accompagnant"
              value={value.accompanying}
              options={OUI_NON}
              disabled={!canWrite}
              onChange={(accompanying) => onChange({ accompanying })}
            />
          </div>
          <div className="flex items-center gap-3">
            <Label
              htmlFor={`rejection-${index}`}
              className="w-28 shrink-0 text-xs font-normal text-text-light"
            >
              Raison de refus
            </Label>
            <Input
              id={`rejection-${index}`}
              value={value.rejectionReason}
              onChange={(e) => onChange({ rejectionReason: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label
              htmlFor={`notes-${index}`}
              className="text-xs font-normal text-text-light"
            >
              Notes de transmission
            </Label>
            <TextArea
              id={`notes-${index}`}
              className="min-h-[56px] h-[56px]"
              value={value.transmissionNotes}
              onChange={(e) =>
                onChange({
                  transmissionNotes: (e.target as HTMLTextAreaElement).value,
                })
              }
            />
          </div>
        </fieldset>
      )}
    </div>
  )
}
