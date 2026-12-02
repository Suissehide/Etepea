import {
  ChevronDown,
  ChevronUp,
  Ellipsis,
  EyeIcon,
  FileText,
  Mail,
  Trash2,
} from 'lucide-react'

import { cn } from '../../../libs/utils.ts'
import { Button } from '../../ui/button.tsx'
import { Input, TextArea } from '../../ui/input.tsx'
import { Label } from '../../ui/label.tsx'
import {
  PopoverContent,
  PopoverMenuItem,
  PopoverRoot,
  PopoverTrigger,
} from '../../ui/popover.tsx'
import { ToggleGroup, ToggleGroupItem } from '../../ui/toggle-group.tsx'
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
          className={cn(SEGMENT, 'h-6.5 px-2 text-xs', o.on)}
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
    label: 'Vu',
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
  canWrite: boolean
  expanded: boolean
  onToggle: () => void
  onChange: (patch: Partial<AppointmentPatientValue>) => void
  onOpenPatient: () => void
  onRemove: () => void
}

// Une ligne patient de la fiche rendez-vous (maquette 28b) : présence en trois états et
// convocation sur la ligne ; accompagnant, raison de refus et notes en dépliant.
export function AppointmentPatientRow({
  index,
  value,
  lastName,
  firstName,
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
        <button
          type="button"
          onClick={onOpenPatient}
          title="Ouvrir la fiche patient"
          className="flex-1 min-w-0 truncate text-left text-sm cursor-pointer underline decoration-border-dark underline-offset-4 hover:text-primary hover:decoration-primary"
        >
          <span className="font-semibold">{lastName}</span> {firstName}
        </button>
        {value.transmissionNotes && (
          <FileText
            aria-label="Note de transmission"
            className="w-3.5 h-3.5 shrink-0 text-primary"
          />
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
          <PopoverRoot>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="icon"
                size="icon-sm"
                aria-label="Plus d'actions"
              >
                <Ellipsis className="w-4 h-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-56">
              <PopoverMenuItem
                variant="destructive"
                icon={<Trash2 className="w-4 h-4" />}
                onClick={onRemove}
              >
                Retirer le patient
              </PopoverMenuItem>
            </PopoverContent>
          </PopoverRoot>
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
              placeholder="Si le patient refuse le rendez-vous"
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
