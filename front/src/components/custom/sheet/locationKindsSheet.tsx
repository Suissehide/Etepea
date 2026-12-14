import { Plus, X } from 'lucide-react'
import { useState } from 'react'

import { useLocationKinds } from '../../../queries/useLocation.ts'
import type { LocationKindEdit } from '../../../types/location.ts'
import { Button } from '../../ui/button.tsx'
import { Input } from '../../ui/input.tsx'
import { EditSheet } from './editSheet.tsx'

// Monté à chaque ouverture : la liste part des types tels qu'ils sont.
function LocationKindsSheet({ onClose }: { onClose: () => void }) {
  const { kinds, saveKinds } = useLocationKinds()
  const [lignes, setLignes] = useState<(LocationKindEdit & { cle: number })[]>(
    () => kinds.map((name, cle) => ({ name, from: name, cle })),
  )
  const [erreur, setErreur] = useState<string>()

  const modifier = (cle: number, name: string) =>
    setLignes((l) => l.map((x) => (x.cle === cle ? { ...x, name } : x)))

  const enregistrer = () => {
    const propres = lignes.map(({ name, from }) => ({
      name: name.trim(),
      from,
    }))
    if (propres.some((k) => !k.name)) {
      setErreur('Chaque type a besoin d’un nom.')
      return
    }
    if (new Set(propres.map((k) => k.name)).size !== propres.length) {
      setErreur('Deux types portent le même nom.')
      return
    }
    saveKinds.mutate(propres, { onSuccess: onClose })
  }

  return (
    <EditSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Types de salle"
      onSave={enregistrer}
      saving={saveKinds.isPending}
    >
      <p className="text-[13px] leading-snug text-text-light text-pretty">
        Proposés dans la fiche d'une salle et dans le filtre de l'occupation.
        Renommer un type le renomme sur ses salles ; le supprimer le retire des
        salles qui le portent.
      </p>
      <div className="flex flex-col gap-2">
        {lignes.map((ligne, i) => (
          <div key={ligne.cle} className="flex items-center gap-2">
            <Input
              value={ligne.name}
              onChange={(e) => modifier(ligne.cle, e.target.value)}
              aria-label={`Type ${i + 1}`}
              placeholder="Nom du type"
              className="flex-1"
            />
            <Button
              type="button"
              variant="icon-danger"
              size="icon-md"
              aria-label={`Supprimer ${ligne.name || 'ce type'}`}
              onClick={() =>
                setLignes((l) => l.filter((x) => x.cle !== ligne.cle))
              }
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={() => setLignes((l) => [...l, { name: '', cle: Date.now() }])}
      >
        <Plus className="h-4 w-4" />
        Ajouter un type
      </Button>
      {erreur && <p className="text-sm text-destructive">{erreur}</p>}
    </EditSheet>
  )
}

export default LocationKindsSheet
