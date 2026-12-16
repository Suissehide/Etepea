import { Button } from '@etepea/ui/button'
import { cn } from '@etepea/ui/cn'
import { Input } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import {
  Popup,
  PopupBody,
  PopupContent,
  PopupFooter,
  PopupHeader,
  PopupTitle,
} from '@etepea/ui/popup'
import { HeartPulse, Stethoscope, UserRound } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'

import { useCorrespondantMutations } from '@/queries/useCorrespondant.ts'
import type {
  Correspondant,
  EcritureCorrespondant,
} from '@/types/correspondant.ts'

// Une pastille par grande famille : la spécialité suffit à la reconnaître dans une liste.
const familleDe = (specialty: string | null | undefined) => {
  const s = (specialty ?? '').toLowerCase()
  if (s.includes('cardio')) {
    return { Icone: HeartPulse, teinte: 'bg-red-100 text-red-700' }
  }
  if (
    s.includes('général') ||
    s.includes('general') ||
    s.includes('traitant')
  ) {
    return { Icone: Stethoscope, teinte: 'bg-green-100 text-green-700' }
  }
  return { Icone: UserRound, teinte: 'bg-indigo-100 text-indigo-700' }
}

export function PastilleCorrespondant({
  specialty,
  patient,
  className,
}: {
  specialty?: string | null
  patient?: boolean
  className?: string
}) {
  const { Icone, teinte } = patient
    ? { Icone: UserRound, teinte: 'bg-primary/10 text-primary' }
    : familleDe(specialty)
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-full',
        teinte,
        className,
      )}
    >
      <Icone className="size-3.5" />
    </span>
  )
}

// Ligne de détail : spécialité, ville ou adresse, MSSanté.
export const detailDe = (
  c: Pick<Correspondant, 'specialty' | 'address' | 'mssante' | 'rpps'>,
) =>
  [c.specialty, c.address, c.rpps && `RPPS ${c.rpps}`, c.mssante && 'MSSanté']
    .filter(Boolean)
    .join(' · ')

type Valeurs = Required<
  Pick<
    EcritureCorrespondant,
    'name' | 'specialty' | 'rpps' | 'address' | 'phone' | 'mssante'
  >
>

export const VIDE: Valeurs = {
  name: '',
  specialty: '',
  rpps: '',
  address: '',
  phone: '',
  mssante: '',
}

export const valeursDe = (c?: Partial<Correspondant>): Valeurs => ({
  name: c?.name ?? '',
  specialty: c?.specialty ?? '',
  rpps: c?.rpps ?? '',
  address: c?.address ?? '',
  phone: c?.phone ?? '',
  mssante: c?.mssante ?? '',
})

const CHAMPS: {
  cle: keyof Valeurs
  label: string
  placeholder?: string
  large?: boolean
}[] = [
  {
    cle: 'name',
    label: 'Civilité et nom',
    placeholder: 'Dr Prénom Nom',
    large: true,
  },
  { cle: 'specialty', label: 'Spécialité', placeholder: 'Médecin généraliste' },
  { cle: 'rpps', label: 'RPPS' },
  { cle: 'address', label: 'Adresse', large: true },
  { cle: 'phone', label: 'Téléphone' },
  { cle: 'mssante', label: 'MSSanté', placeholder: 'nom@…mssante.fr' },
]

// Les champs d'une fiche, partagés par la création et les Réglages ; `onBlur` enregistre champ par champ.
export function ChampsCorrespondant({
  valeurs,
  onChange,
  onBlur,
  idPrefix,
}: {
  valeurs: Valeurs
  onChange: (cle: keyof Valeurs, valeur: string) => void
  onBlur?: (cle: keyof Valeurs) => void
  idPrefix: string
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {CHAMPS.map(({ cle, label, placeholder, large }) => (
        <div
          key={cle}
          className={cn('flex flex-col gap-1.5', large && 'col-span-2')}
        >
          <Label htmlFor={`${idPrefix}-${cle}`}>{label}</Label>
          <Input
            id={`${idPrefix}-${cle}`}
            placeholder={placeholder}
            value={valeurs[cle] ?? ''}
            onChange={(e) => onChange(cle, e.target.value)}
            onBlur={() => onBlur?.(cle)}
          />
        </div>
      ))}
    </div>
  )
}

// « Saisir un correspondant à la main » : la fiche rejoint le carnet du service.
export function NouveauCorrespondant({
  open,
  onOpenChange,
  nomInitial = '',
  onCree,
  enPlus,
  libelle = 'Ajouter au carnet',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  nomInitial?: string
  onCree?: (c: Correspondant) => void | Promise<void>
  enPlus?: ReactNode
  libelle?: string
}) {
  const { creer } = useCorrespondantMutations()
  const [valeurs, setValeurs] = useState<Valeurs>(VIDE)
  useEffect(() => {
    if (open) {
      setValeurs({ ...VIDE, name: nomInitial })
    }
  }, [open, nomInitial])

  const enregistrer = async () => {
    try {
      const cree = await creer.mutateAsync(valeurs)
      await onCree?.(cree)
      onOpenChange(false)
    } catch {
      // Annoncé par la mutation.
    }
  }

  return (
    <Popup modal open={open} onOpenChange={onOpenChange}>
      <PopupContent size="lg" className="max-w-xl">
        <PopupHeader>
          <PopupTitle className="font-bold text-lg">
            Nouveau correspondant
          </PopupTitle>
        </PopupHeader>
        <PopupBody className="flex flex-col gap-3">
          <ChampsCorrespondant
            idPrefix="nouveau-correspondant"
            valeurs={valeurs}
            onChange={(cle, v) => setValeurs((p) => ({ ...p, [cle]: v }))}
          />
          {enPlus}
        </PopupBody>
        <PopupFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button
            disabled={!valeurs.name.trim()}
            isLoading={creer.isPending}
            onClick={enregistrer}
          >
            {libelle}
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}
