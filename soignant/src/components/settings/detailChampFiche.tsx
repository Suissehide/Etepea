import { Button } from '@etepea/ui/button'
import { Input } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import { Select } from '@etepea/ui/select'
import { Archive, Lock } from 'lucide-react'

import {
  ChoixDuType,
  Inspecteur,
  InspecteurBloc,
  ListeReponses,
  OptionInterrupteur,
  useSaisieDifferee,
} from '@/components/settings/editeur.tsx'
import { MoveButtons } from '@/components/settings/iconButton.tsx'
import { SERVICE_FIELD_FAMILLE } from '@/constants/serviceFieldTypes.tsx'
import { useServiceFieldMutations } from '@/queries/useServiceField.ts'
import type {
  ServiceField,
  ServiceFieldCategory,
  ServiceFieldType,
} from '@/types/serviceField.ts'
import {
  BUILT_IN_FIELD_LABELS,
  BUILT_IN_FIELD_TYPES,
  pleineLargeur,
  REQUIRED_BUILT_IN_FIELDS,
} from '@/utils/builtInFields.ts'

const CHOICE_TYPES = new Set(['choice', 'multichoice'])

const TYPES_CHAMP: ServiceFieldType[] = [
  'text',
  'longtext',
  'number',
  'date',
  'choice',
  'multichoice',
  'boolean',
]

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
  // Après un changement de catégorie : le détail suit le champ.
  onMoved: (categoryId: string) => void
}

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

// Saisie qui s'enregistre seule (pause de frappe, perte de focus) ; un libellé vide n'est pas envoyé.
function SaisieAuto({
  id,
  label,
  valeur,
  videPermis = false,
  onSave,
}: {
  id: string
  label: string
  valeur: string
  videPermis?: boolean
  onSave: (valeur: string) => void
}) {
  const { saisie, changer, valider } = useSaisieDifferee(valeur, (v) => {
    if (videPermis || v.trim()) {
      onSave(v.trim())
    }
  })
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={saisie}
        onChange={(e) => changer(e.target.value)}
        onBlur={valider}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        aria-invalid={!videPermis && !saisie.trim()}
      />
      {!videPermis && !saisie.trim() && (
        <p className="text-xs text-destructive">Le libellé est nécessaire.</p>
      )}
    </div>
  )
}

function ReponsesDuChamp({ field }: { field: ServiceField }) {
  const { update, createChoice, updateChoice, reorderChoices } =
    useServiceFieldMutations()
  const actifs = field.choices.filter((c) => !c.archived)
  const retires = field.choices.filter((c) => c.archived)
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-text-dark">Type</span>
        <ChoixDuType
          types={TYPES_CHAMP.map((t) => ({
            valeur: t,
            famille: SERVICE_FIELD_FAMILLE[t],
          }))}
          valeur={field.type}
          disabled
        />
        <p className="text-xs text-text-light">
          Le type se choisit à la création du champ.
        </p>
      </div>
      {field.type === 'number' && (
        <SaisieAuto
          id="detail-unite"
          label="Unité"
          valeur={field.unit ?? ''}
          videPermis
          onSave={(unit) => update.mutate({ id: field.id, unit: unit || null })}
        />
      )}
      {CHOICE_TYPES.has(field.type) && (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-text-dark">Réponses</span>
          <ListeReponses
            reponses={actifs.map((c) => ({ id: c.id, libelle: c.label }))}
            onRenommer={(choiceID, label) =>
              updateChoice.mutate({ fieldID: field.id, choiceID, label })
            }
            onRetirer={(choiceID) =>
              updateChoice.mutate({
                fieldID: field.id,
                choiceID,
                archived: true,
              })
            }
            onAjouter={(label) =>
              createChoice.mutate({ fieldID: field.id, label })
            }
            // Le back attend tous les choix : les retirés restent en fin de liste.
            onReordonner={(ids) =>
              reorderChoices.mutate({
                fieldID: field.id,
                ids: [...ids, ...retires.map((c) => c.id)],
              })
            }
          />
        </div>
      )}
    </>
  )
}

// Inspecteur de Réglages › Fiche patient (maquette 42a) : tout s'enregistre dès la saisie.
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
  const { update, moveBuiltIn, setBuiltInWidth } = useServiceFieldMutations()
  const titre = field?.label ?? BUILT_IN_FIELD_LABELS[itemId] ?? itemId
  const verrouille = !field && REQUIRED_BUILT_IN_FIELDS.has(itemId)
  const options = categories
    .filter((c) => !c.archived)
    .map((c) => ({ value: c.id, label: c.label }))
  const categorie = categories.find((c) => c.id === categoryId)

  const changerCategorie = (cible: string) => {
    if (cible === categoryId) {
      return
    }
    const apres = { onSuccess: () => onMoved(cible) }
    if (field) {
      update.mutate({ id: field.id, categoryId: cible }, apres)
    } else {
      moveBuiltIn.mutate({ key: itemId, categoryId: cible }, apres)
    }
  }

  return (
    <Inspecteur
      libelle="Détail du champ"
      type={
        SERVICE_FIELD_FAMILLE[
          field?.type ?? BUILT_IN_FIELD_TYPES[itemId] ?? 'text'
        ]
      }
      titre={titre}
      sousTitre={
        field ? `Champ · ${categorie?.label ?? ''}` : 'Champ natif de la fiche'
      }
      onFermer={onClose}
      pied={
        !verrouille && (
          <Button
            variant="icon-danger"
            size="sm"
            className="ml-auto px-2.5"
            onClick={onDelete}
          >
            <Archive className="w-4 h-4" />
            Retirer de la fiche
          </Button>
        )
      }
    >
      <InspecteurBloc titre="Champ">
        {field ? (
          <SaisieAuto
            id="detail-libelle"
            label="Libellé"
            valeur={field.label}
            onSave={(label) => update.mutate({ id: field.id, label })}
          />
        ) : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="detail-libelle">Libellé</Label>
            <ChampLectureSeule id="detail-libelle" value={titre} />
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="detail-categorie">Catégorie</Label>
          <Select
            id="detail-categorie"
            options={options}
            value={categoryId}
            clearable={false}
            onValueChange={(value) => value && changerCategorie(value)}
          />
        </div>
      </InspecteurBloc>

      {field && (
        <InspecteurBloc titre="Réponse">
          <ReponsesDuChamp field={field} />
        </InspecteurBloc>
      )}

      <InspecteurBloc titre="Options">
        {field && (
          <>
            <OptionInterrupteur
              id="detail-clinique"
              libelle="Clinique"
              description="Masqué aux rôles Secrétariat et Lecture. Se choisit à la création."
              checked={field.clinical}
              disabled
            />
            <OptionInterrupteur
              id="detail-obligatoire"
              libelle="Obligatoire"
              description="La fiche ne s’enregistre pas tant qu’il est vide."
              checked={!!field.required}
              onChange={(required) => update.mutate({ id: field.id, required })}
            />
          </>
        )}
        {categorie && (
          <OptionInterrupteur
            id="detail-pleine-largeur"
            libelle="Pleine largeur"
            description="Occupe toute la ligne de la fiche. Sinon, deux champs se placent côte à côte."
            checked={pleineLargeur(categorie, { id: itemId, field })}
            onChange={(fullWidth) =>
              field
                ? update.mutate({ id: field.id, fullWidth })
                : setBuiltInWidth.mutate({ key: itemId, fullWidth })
            }
          />
        )}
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
      </InspecteurBloc>
    </Inspecteur>
  )
}
