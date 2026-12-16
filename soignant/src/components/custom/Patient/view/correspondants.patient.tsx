import { Button } from '@etepea/ui/button'
import { Input } from '@etepea/ui/input'
import {
  PopoverContent,
  PopoverMenuItem,
  PopoverRoot,
  PopoverSeparator,
  PopoverTrigger,
} from '@etepea/ui/popover'
import { Tag } from '@etepea/ui/tag'
import { Ellipsis, Plus } from 'lucide-react'
import { useState } from 'react'

import { ChoixCorrespondant } from '@/components/custom/Correspondant/choixCorrespondant.tsx'
import {
  detailDe,
  PastilleCorrespondant,
} from '@/components/custom/Correspondant/correspondant.tsx'
import { PanneauCorrespondant } from '@/components/custom/Correspondant/panneauCorrespondant.tsx'
import { useCan } from '@/hooks/useCan.ts'
import {
  useCorrespondantMutations,
  useCorrespondantsDuDossierQuery,
} from '@/queries/useCorrespondant.ts'
import type { CorrespondantDuDossier } from '@/types/correspondant.ts'
import type { Patient } from '@/types/patient.ts'

// Aperçu général › Correspondants : les médecins du patient, liés au carnet du service,
// avec leur rôle dans ce dossier ; proposés en premier dans ses courriers.
export default function CorrespondantsPatient({
  patient,
}: {
  patient?: Patient
}) {
  // Les médecins d'un patient relèvent du dossier clinique.
  const canRead = useCan('clinical:read')
  return canRead && patient ? <ListeCorrespondants patient={patient} /> : null
}

function ListeCorrespondants({ patient }: { patient: Patient }) {
  const canWrite = useCan('clinical:write')
  const { liens } = useCorrespondantsDuDossierQuery(patient.id)
  const { lier } = useCorrespondantMutations()

  return (
    <section
      aria-labelledby="correspondants-titre"
      className="flex min-w-0 flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-3">
        <h4
          id="correspondants-titre"
          className="text-base font-semibold text-foreground"
        >
          Correspondants{' '}
          <span className="font-normal text-text-light">({liens.length})</span>
        </h4>
        {canWrite && (
          <ChoixCorrespondant
            exclus={new Set(liens.map((l) => l.correspondentId))}
            libelleNouveau="Saisir un correspondant à la main"
            onChoisir={async (choix) => {
              if (choix.type !== 'correspondant') {
                return
              }
              try {
                await lier.mutateAsync({
                  patientID: patient.id,
                  correspondentId: choix.correspondant.id,
                  // Le premier médecin ajouté devient le médecin traitant : on le change d'un clic.
                  isTreatingPhysician: !liens.some(
                    (l) => l.isTreatingPhysician,
                  ),
                })
              } catch {
                // Annoncé par la mutation.
              }
            }}
          >
            <Button variant="outline" size="sm">
              <Plus aria-hidden className="size-4" />
              Ajouter
            </Button>
          </ChoixCorrespondant>
        )}
      </div>
      <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-[10px] border border-border">
        {liens.length === 0 ? (
          <li className="p-5 text-sm text-text-light">
            Aucun correspondant. Ajoutez le médecin traitant pour lui adresser
            les courriers.
          </li>
        ) : (
          liens.map((l) => (
            <LigneCorrespondant
              key={l.id}
              lien={l}
              patientID={patient.id}
              canWrite={canWrite}
            />
          ))
        )}
      </ul>
    </section>
  )
}

function LigneCorrespondant({
  lien,
  patientID,
  canWrite,
}: {
  lien: CorrespondantDuDossier
  patientID: string
  canWrite: boolean
}) {
  const { modifierLien, delier } = useCorrespondantMutations()
  const [menu, setMenu] = useState(false)
  const [fiche, setFiche] = useState(false)
  const [role, setRole] = useState<string | null>(null)
  const c = lien.correspondent

  const enregistrerRole = () => {
    if (role !== null && role.trim() !== (lien.role ?? '')) {
      modifierLien.mutate({ patientID, id: lien.id, role: role.trim() || null })
    }
    setRole(null)
  }

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <PastilleCorrespondant specialty={c.specialty} className="size-8" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {canWrite ? (
            <button
              type="button"
              onClick={() => setFiche(true)}
              className="cursor-pointer truncate text-left hover:text-primary hover:underline"
            >
              {c.name}
            </button>
          ) : (
            <span className="truncate">{c.name}</span>
          )}
          {lien.isTreatingPhysician && <Tag ton="info">Médecin traitant</Tag>}
        </div>
        {role === null ? (
          <div className="truncate text-xs text-text-light">
            {lien.role && (
              <span className="font-medium text-foreground">
                {lien.role} ·{' '}
              </span>
            )}
            {detailDe(c)}
          </div>
        ) : (
          <Input
            autoFocus
            aria-label={`Rôle de ${c.name} dans ce dossier`}
            placeholder="Adresseur, suivi diététique…"
            className="mt-1 h-8"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            onBlur={enregistrerRole}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                enregistrerRole()
              }
              if (e.key === 'Escape') {
                setRole(null)
              }
            }}
          />
        )}
      </div>
      {canWrite && (
        <PopoverRoot open={menu} onOpenChange={setMenu}>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Actions pour ${c.name}`}
            >
              <Ellipsis aria-hidden className="size-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72">
            {!lien.isTreatingPhysician && (
              <PopoverMenuItem
                onClick={() => {
                  setMenu(false)
                  modifierLien.mutate({
                    patientID,
                    id: lien.id,
                    isTreatingPhysician: true,
                  })
                }}
              >
                Désigner comme médecin traitant
              </PopoverMenuItem>
            )}
            <PopoverMenuItem
              onClick={() => {
                setMenu(false)
                setRole(lien.role ?? '')
              }}
            >
              Changer le rôle dans ce dossier
            </PopoverMenuItem>
            <PopoverMenuItem
              onClick={() => {
                setMenu(false)
                setFiche(true)
              }}
            >
              Modifier la fiche
            </PopoverMenuItem>
            <PopoverSeparator />
            <PopoverMenuItem
              variant="destructive"
              onClick={() => {
                setMenu(false)
                delier.mutate({ patientID, id: lien.id })
              }}
            >
              Retirer de ce dossier
            </PopoverMenuItem>
          </PopoverContent>
        </PopoverRoot>
      )}
      <PanneauCorrespondant
        correspondant={fiche ? c : null}
        onClose={() => setFiche(false)}
      />
    </li>
  )
}
