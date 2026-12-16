import { Button } from '@etepea/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@etepea/ui/sheet'
import { Check } from 'lucide-react'
import { useState } from 'react'

import {
  useCorrespondantMutations,
  usePatientsDuCorrespondantQuery,
} from '@/queries/useCorrespondant.ts'
import type { Correspondant } from '@/types/correspondant.ts'
import {
  ChampsCorrespondant,
  PastilleCorrespondant,
  valeursDe,
} from './correspondant.tsx'

type Fiche = Omit<Correspondant, 'patientCount'>

// Fiche d'un correspondant en panneau latéral, ouverte depuis les Réglages ou un dossier :
// chaque champ s'enregistre en quittant la saisie, la fiche est commune à tous les dossiers.
export function PanneauCorrespondant({
  correspondant,
  onClose,
  archivable = false,
}: {
  correspondant: Fiche | null
  onClose: () => void
  archivable?: boolean
}) {
  return (
    <Sheet
      open={Boolean(correspondant)}
      onOpenChange={(ouvert) => !ouvert && onClose()}
    >
      <SheetContent className="flex h-full max-w-full flex-col gap-0">
        {correspondant && (
          <ContenuFiche
            key={correspondant.id}
            correspondant={correspondant}
            archivable={archivable}
            onArchive={onClose}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function ContenuFiche({
  correspondant,
  archivable,
  onArchive,
}: {
  correspondant: Fiche
  archivable: boolean
  onArchive: () => void
}) {
  const { modifier } = useCorrespondantMutations()
  const [valeurs, setValeurs] = useState(valeursDe(correspondant))
  const [enregistre, setEnregistre] = useState(false)
  const [tous, setTous] = useState(false)
  const patients = usePatientsDuCorrespondantQuery(correspondant.id)

  const enregistrer = (cle: keyof typeof valeurs) => {
    const valeur = valeurs[cle]?.trim() ?? ''
    if (valeur === (correspondant[cle] ?? '')) {
      return
    }
    if (cle === 'name' && !valeur) {
      setValeurs((v) => ({ ...v, name: correspondant.name }))
      return
    }
    modifier.mutate(
      { id: correspondant.id, [cle]: valeur || null },
      { onSuccess: () => setEnregistre(true) },
    )
  }
  const archiver = (archived: boolean) =>
    modifier.mutate(
      { id: correspondant.id, archived },
      { onSuccess: onArchive },
    )

  return (
    <>
      <SheetHeader className="flex-row items-center gap-3 space-y-0 border-b border-border px-5 pt-[18px] pb-4 pr-14">
        <PastilleCorrespondant
          specialty={correspondant.specialty}
          className="size-9"
        />
        <div className="min-w-0">
          <SheetTitle className="m-0 truncate text-lg font-bold">
            {valeurs.name || correspondant.name}
          </SheetTitle>
          <p className="m-0 text-[13px] text-text-light">
            Fiche du carnet, commune à tous les dossiers du service.
          </p>
        </div>
      </SheetHeader>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
        <ChampsCorrespondant
          idPrefix="panneau-correspondant"
          valeurs={valeurs}
          onChange={(cle, v) => setValeurs((p) => ({ ...p, [cle]: v }))}
          onBlur={enregistrer}
        />
        <section className="border-t border-border pt-4">
          <h3 className="mb-1.5 text-sm font-semibold">
            {patients.length === 0
              ? 'Aucun dossier'
              : `${patients.length} ${patients.length > 1 ? 'dossiers' : 'dossier'}`}
          </h3>
          <ul className="flex flex-col gap-1 text-sm">
            {(tous ? patients : patients.slice(0, 8)).map((p) => (
              <li key={p.patientId}>
                {p.lastName.toUpperCase()} {p.firstName}
                {(p.isTreatingPhysician || p.role) && (
                  <span className="text-text-light">
                    {' '}
                    · {p.isTreatingPhysician ? 'médecin traitant' : p.role}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {!tous && patients.length > 8 && (
            <button
              type="button"
              onClick={() => setTous(true)}
              className="mt-1 cursor-pointer text-sm font-semibold text-primary"
            >
              Voir les {patients.length - 8} autres
            </button>
          )}
        </section>
      </div>

      {(archivable || enregistre) && (
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
          {archivable &&
            (correspondant.archivedAt ? (
              <Button
                variant="outline"
                size="sm"
                isLoading={modifier.isPending}
                onClick={() => archiver(false)}
              >
                Restaurer
              </Button>
            ) : (
              <Button
                variant="destructive-outline"
                size="sm"
                isLoading={modifier.isPending}
                onClick={() => archiver(true)}
              >
                Archiver
              </Button>
            ))}
          <span className="ml-auto flex items-center gap-1.5 text-sm text-text-light">
            {enregistre && (
              <>
                <Check aria-hidden className="size-4 text-green-600" />
                Enregistré
              </>
            )}
          </span>
        </div>
      )}
    </>
  )
}
