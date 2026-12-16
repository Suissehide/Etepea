import { Input } from '@etepea/ui/input'
import { PopoverContent, PopoverRoot, PopoverTrigger } from '@etepea/ui/popover'
import { Search, UserPlus } from 'lucide-react'
import { type ReactNode, useState } from 'react'

import { useCorrespondantsQuery } from '@/queries/useCorrespondant.ts'
import type {
  Correspondant,
  CorrespondantDuDossier,
} from '@/types/correspondant.ts'
import {
  detailDe,
  NouveauCorrespondant,
  PastilleCorrespondant,
} from './correspondant.tsx'

export type Choix =
  | {
      type: 'correspondant'
      correspondant: Omit<Correspondant, 'patientCount'>
    }
  | { type: 'patient' }

const normaliser = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const trouve = (
  c: Pick<Correspondant, 'name' | 'specialty' | 'address' | 'rpps'>,
  q: string,
) =>
  !q ||
  normaliser(
    [c.name, c.specialty, c.address, c.rpps].filter(Boolean).join(' '),
  ).includes(normaliser(q))

function Ligne({
  titre,
  qualite,
  detail,
  specialty,
  patient,
  onClick,
}: {
  titre: string
  qualite?: string | null
  detail?: string
  specialty?: string | null
  patient?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-primary/10 focus-visible:bg-primary/10 outline-none"
    >
      <PastilleCorrespondant specialty={specialty} patient={patient} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">
          <span className="font-semibold">{titre}</span>
          {qualite && <span className="text-text-light"> · {qualite}</span>}
        </span>
        {detail && (
          <span className="block truncate text-xs text-text-light">
            {detail}
          </span>
        )}
      </span>
    </button>
  )
}

const Rubrique = ({ children }: { children: ReactNode }) => (
  <div className="px-2 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wide text-text-light">
    {children}
  </div>
)

// Choisir un destinataire (maquette 50d) : d'abord les correspondants du dossier et le patient,
// puis le carnet du service ; à défaut, une saisie à la main qui rejoint le carnet.
export function ChoixCorrespondant({
  children,
  dossier = [],
  exclus,
  patient,
  onChoisir,
  libelleNouveau = 'Saisir un correspondant à la main',
}: {
  children: ReactNode
  dossier?: CorrespondantDuDossier[]
  exclus: Set<string>
  patient?: { nom: string; detail?: string } | null
  onChoisir: (choix: Choix) => void | Promise<void>
  libelleNouveau?: string
}) {
  const [ouvert, setOuvert] = useState(false)
  const [q, setQ] = useState('')
  const [nouveau, setNouveau] = useState(false)
  const { correspondants } = useCorrespondantsQuery()

  const duDossier = dossier.filter(
    (l) => !exclus.has(l.correspondentId) && trouve(l.correspondent, q),
  )
  const idsDuDossier = new Set(dossier.map((l) => l.correspondentId))
  const carnet = correspondants
    .filter((c) => !(exclus.has(c.id) || idsDuDossier.has(c.id)))
    .filter((c) => trouve(c, q))
  const montrePatient =
    patient && (!q || normaliser(patient.nom).includes(normaliser(q)))

  const choisir = async (choix: Choix) => {
    setOuvert(false)
    setQ('')
    await onChoisir(choix)
  }

  return (
    <>
      <PopoverRoot open={ouvert} onOpenChange={setOuvert}>
        <PopoverTrigger asChild>{children}</PopoverTrigger>
        <PopoverContent align="start" className="w-[26rem] p-2">
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-text-light"
            />
            <Input
              autoFocus
              aria-label="Rechercher un correspondant"
              placeholder="Nom, spécialité, ville ou RPPS"
              className="pl-8"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="mt-1 max-h-80 overflow-y-auto">
            {(duDossier.length > 0 || montrePatient) && (
              <Rubrique>Dossier du patient</Rubrique>
            )}
            {duDossier.map((l) => (
              <Ligne
                key={l.id}
                titre={l.correspondent.name}
                qualite={
                  l.isTreatingPhysician
                    ? 'médecin traitant'
                    : l.role?.toLowerCase()
                }
                detail={detailDe(l.correspondent)}
                specialty={l.correspondent.specialty}
                onClick={() =>
                  choisir({
                    type: 'correspondant',
                    correspondant: l.correspondent,
                  })
                }
              />
            ))}
            {montrePatient && patient && (
              <Ligne
                titre={patient.nom}
                qualite="patient"
                detail={patient.detail}
                patient
                onClick={() => choisir({ type: 'patient' })}
              />
            )}
            {carnet.length > 0 && <Rubrique>Carnet du service</Rubrique>}
            {carnet.slice(0, 8).map((c) => (
              <Ligne
                key={c.id}
                titre={c.name}
                detail={detailDe(c)}
                specialty={c.specialty}
                onClick={() =>
                  choisir({ type: 'correspondant', correspondant: c })
                }
              />
            ))}
            {carnet.length > 8 && (
              <p className="px-2 py-1 text-xs text-text-light">
                {carnet.length - 8} autres : précisez la recherche.
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setOuvert(false)
                setNouveau(true)
              }}
              className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-semibold text-primary hover:bg-primary/10"
            >
              <UserPlus aria-hidden className="size-4" />
              {q ? `Ajouter « ${q} » au carnet` : libelleNouveau}
            </button>
          </div>
        </PopoverContent>
      </PopoverRoot>
      <NouveauCorrespondant
        open={nouveau}
        onOpenChange={setNouveau}
        nomInitial={q}
        onCree={(c) => {
          setQ('')
          return onChoisir({ type: 'correspondant', correspondant: c })
        }}
      />
    </>
  )
}
