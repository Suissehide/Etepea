import { Lock, Trash2, X } from 'lucide-react'
import { useState } from 'react'

import ServiceFieldForm from '@/components/custom/popup/serviceFieldForm.tsx'
import { IconButton, MoveButtons } from '@/components/settings/iconButton.tsx'
import { Tag } from '@/components/settings/tag.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Checkbox, Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Select } from '@/components/ui/select.tsx'
import { SERVICE_FIELD_TYPE_LABELS } from '@/constants/serviceFieldTypes.tsx'
import { useServiceFieldMutations } from '@/queries/useServiceField.ts'
import type {
  ServiceField,
  ServiceFieldCategory,
  UpdateServiceFieldParams,
} from '@/types/serviceField.ts'
import {
  BUILT_IN_FIELD_LABELS,
  REQUIRED_BUILT_IN_FIELDS,
} from '@/utils/builtInFields.ts'

const CHOICE_TYPES = new Set(['choice', 'multichoice'])

export interface DetailChampFicheProps {
  // Identifiant de l'élément : id d'un champ ajouté, ou clé d'un champ natif.
  itemId: string
  field?: ServiceField
  categoryId: string
  categories: ServiceFieldCategory[]
  canMoveUp: boolean
  canMoveDown: boolean
  isReorderPending: boolean
  onMoveUp: () => void
  onMoveDown: () => void
  onClose: () => void
  onDelete: () => void
  // Après un changement de catégorie enregistré : le détail suit le champ.
  onMoved: (categoryId: string) => void
}

// Corps du PATCH : seulement ce qui change ; `categoryId` range le champ en fin de catégorie (back).
const updatePayload = (
  field: ServiceField,
  label: string,
  unit: string,
  categoryId: string,
): UpdateServiceFieldParams => ({
  id: field.id,
  ...(label.trim() === field.label ? {} : { label: label.trim() }),
  ...(field.type === 'number' && unit !== (field.unit ?? '')
    ? { unit: unit || null }
    : {}),
  ...(categoryId === field.categoryId ? {} : { categoryId }),
})

function ChampLectureSeule({ id, value }: { id: string; value: string }) {
  return (
    <div className="relative">
      <Input id={id} value={value} disabled readOnly className="pr-9" />
      <Lock
        aria-hidden="true"
        className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#cbd5e1]"
      />
    </div>
  )
}

function ChoixDuChamp({ field }: { field: ServiceField }) {
  const actifs = field.choices.filter((c) => !c.archived)
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-text-dark">Choix</span>
      <div className="flex flex-wrap gap-1.5">
        {actifs.length === 0 ? (
          <span className="text-sm text-text-light">Aucun choix</span>
        ) : (
          actifs.map((c) => <Tag key={c.id}>{c.label}</Tag>)
        )}
      </div>
      <ServiceFieldForm
        categoryId={field.categoryId}
        field={field}
        trigger={
          <Button variant="outline" size="sm" className="self-start">
            Gérer les choix
          </Button>
        }
      />
    </div>
  )
}

function ReglagesChampAjoute({
  field,
  unit,
  onUnitChange,
}: {
  field: ServiceField
  unit: string
  onUnitChange: (unit: string) => void
}) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="detail-type">Type</Label>
        <ChampLectureSeule
          id="detail-type"
          value={SERVICE_FIELD_TYPE_LABELS[field.type]}
        />
      </div>
      {field.type === 'number' && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="detail-unite">Unité</Label>
          <Input
            id="detail-unite"
            value={unit}
            onChange={(e) => onUnitChange(e.target.value)}
          />
        </div>
      )}
      {CHOICE_TYPES.has(field.type) && <ChoixDuChamp field={field} />}
    </>
  )
}

function CliniqueDuChamp({ field }: { field: ServiceField }) {
  // Même contrôle qu'à la création du champ ; il ne se change plus ensuite.
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor="detail-clinique">Clinique</Label>
      <Checkbox
        id="detail-clinique"
        checked={field.clinical}
        disabled
        readOnly
      />
    </div>
  )
}

const sousTitre = (field?: ServiceField) =>
  field
    ? `Champ ajouté · ${SERVICE_FIELD_TYPE_LABELS[field.type]}`
    : 'Champ natif de la fiche'

function PiedDuDetail({
  obligatoire,
  enregistrable,
  enCours,
  onDelete,
  onSave,
}: {
  obligatoire: boolean
  enregistrable: boolean
  enCours: boolean
  onDelete: () => void
  onSave: () => void
}) {
  return (
    <div className="flex items-center gap-2 border-t border-border pt-4">
      {!obligatoire && (
        <Button
          variant="icon-danger"
          size="sm"
          className="px-2.5 whitespace-nowrap"
          onClick={onDelete}
        >
          <Trash2 className="w-4 h-4" />
          Supprimer du formulaire
        </Button>
      )}
      <span className="flex-1" />
      <Button
        size="sm"
        disabled={!enregistrable}
        isLoading={enCours}
        onClick={onSave}
      >
        Enregistrer
      </Button>
    </div>
  )
}

// Panneau de droite de Réglages › Fiche patient (maquette 31c) : tout ce qui se règle sur un champ.
export function DetailChampFiche({
  itemId,
  field,
  categoryId,
  categories,
  canMoveUp,
  canMoveDown,
  isReorderPending,
  onMoveUp,
  onMoveDown,
  onClose,
  onDelete,
  onMoved,
}: DetailChampFicheProps) {
  const { update, moveBuiltIn } = useServiceFieldMutations()
  const [label, setLabel] = useState(field?.label ?? '')
  const [unit, setUnit] = useState(field?.unit ?? '')
  const [categorie, setCategorie] = useState(categoryId)

  const titre = field?.label ?? BUILT_IN_FIELD_LABELS[itemId] ?? itemId
  const obligatoire = !field && REQUIRED_BUILT_IN_FIELDS.has(itemId)
  const options = categories
    .filter((c) => !c.archived)
    .map((c) => ({ value: c.id, label: c.label }))
  const payload = field ? updatePayload(field, label, unit, categorie) : null
  const modifie = payload
    ? Object.keys(payload).length > 1
    : categorie !== categoryId
  const enCours = update.isPending || moveBuiltIn.isPending

  const enregistrer = () => {
    const apres = () => {
      if (categorie !== categoryId) {
        onMoved(categorie)
      }
    }
    if (payload) {
      update.mutate(payload, { onSuccess: apres })
    } else {
      moveBuiltIn.mutate(
        { key: itemId, categoryId: categorie },
        { onSuccess: apres },
      )
    }
  }

  return (
    <aside
      aria-label="Détail du champ"
      className="flex flex-col gap-4 self-start w-full min-w-0 rounded-[10px] border border-border bg-white px-4 py-4 lg:flex-[2] lg:min-w-[320px]"
    >
      <div className="flex items-start gap-2">
        <div className="flex flex-1 flex-col min-w-0">
          <h2 className="truncate text-base font-bold text-foreground">
            {titre}
          </h2>
          <p className="text-xs text-text-light">{sousTitre(field)}</p>
        </div>
        <IconButton label="Fermer le détail" onClick={onClose}>
          <X className="w-4 h-4" />
        </IconButton>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="detail-libelle">Libellé</Label>
        {field ? (
          <Input
            id="detail-libelle"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        ) : (
          <ChampLectureSeule id="detail-libelle" value={titre} />
        )}
      </div>

      {field && (
        <ReglagesChampAjoute field={field} unit={unit} onUnitChange={setUnit} />
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="detail-categorie">Catégorie</Label>
        <Select
          id="detail-categorie"
          options={options}
          value={categorie}
          clearable={false}
          onValueChange={(value) => value && setCategorie(value)}
        />
      </div>

      {field && <CliniqueDuChamp field={field} />}

      <div className="flex items-center gap-1">
        <span className="flex-1 text-sm font-semibold text-text-dark">
          Position
        </span>
        <MoveButtons
          upDisabled={!canMoveUp || isReorderPending}
          downDisabled={!canMoveDown || isReorderPending}
          onUp={onMoveUp}
          onDown={onMoveDown}
        />
      </div>

      <PiedDuDetail
        obligatoire={obligatoire}
        enregistrable={modifie && (!field || !!label.trim())}
        enCours={enCours}
        onDelete={onDelete}
        onSave={enregistrer}
      />
    </aside>
  )
}
