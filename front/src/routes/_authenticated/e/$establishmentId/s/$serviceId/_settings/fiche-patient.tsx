import { createFileRoute, redirect } from '@tanstack/react-router'
import {
  Check,
  ChevronRight,
  GripVertical,
  Lock,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { type DragEvent, useState } from 'react'

import { ConfirmDeleteForm } from '@/components/custom/popup/confirmDeleteForm.tsx'
import ServiceFieldForm from '@/components/custom/popup/serviceFieldForm.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { DetailChampFiche } from '@/components/settings/detailChampFiche.tsx'
import {
  ActionSeparator,
  IconButton,
  MoveButtons,
  RestoreButton,
} from '@/components/settings/iconButton.tsx'
import {
  CardFooterButton,
  poserImageDeGlisser,
  SettingsCard,
  SettingsRow,
} from '@/components/settings/settingsCard.tsx'
import {
  DeletedBanner,
  SettingsPageHeader,
} from '@/components/settings/settingsPageHeader.tsx'
import { Tag } from '@/components/settings/tag.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import {
  Popup,
  PopupBody,
  PopupContent,
  PopupFooter,
  PopupHeader,
  PopupTitle,
  PopupTrigger,
} from '@/components/ui/popup.tsx'
import {
  SERVICE_FIELD_TYPE_ICONS,
  SERVICE_FIELD_TYPE_LABELS,
} from '@/constants/serviceFieldTypes.tsx'
import { TOAST_SEVERITY } from '@/constants/ui.constant.ts'
import { can, useCan } from '@/hooks/useCan.ts'
import { useToast } from '@/hooks/useToast.ts'
import { cn } from '@/libs/utils.ts'
import {
  useServiceFieldCategoriesQuery,
  useServiceFieldMutations,
  useServiceFieldsQuery,
} from '@/queries/useServiceField.ts'
import type {
  ServiceField,
  ServiceFieldCategory,
} from '@/types/serviceField.ts'
import {
  BUILT_IN_FIELD_LABELS,
  BUILT_IN_HOME,
  type CategoryItem,
  categoryItems,
  DATE_FIELD_LABELS,
  hiddenBuiltIns,
  REQUIRED_BUILT_IN_FIELDS,
} from '@/utils/builtInFields.ts'
import { resolveTenantContext } from '@/utils/tenant-context.ts'

export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/_settings/fiche-patient',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'patient-form:write')) {
      throw redirect({
        to: '/e/$establishmentId/s/$serviceId/agenda',
        params,
      })
    }
  },
  component: FichePatientSettings,
})

function AjouterCategorie() {
  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState('')
  const { createCategory } = useServiceFieldMutations()

  const submit = () => {
    const trimmed = label.trim()
    if (!trimmed || createCategory.isPending) {
      return
    }
    createCategory.mutate({ label: trimmed })
    setLabel('')
    setOpen(false)
  }

  return (
    <Popup modal open={open} onOpenChange={setOpen}>
      <PopupTrigger asChild>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm font-semibold text-primary cursor-pointer hover:bg-primary/5"
        >
          <Plus className="w-4 h-4" />
          Nouvelle catégorie
        </button>
      </PopupTrigger>

      <PopupContent>
        <PopupHeader>
          <PopupTitle className="font-bold text-xl">
            Ajouter une catégorie
          </PopupTitle>
        </PopupHeader>

        <PopupBody>
          <div className="flex flex-col gap-1">
            <Label htmlFor="nouvelle-categorie-libelle">Libellé</Label>
            <Input
              id="nouvelle-categorie-libelle"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submit()
                }
              }}
            />
          </div>
        </PopupBody>

        <PopupFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            <X className="w-4 h-4" />
            Annuler
          </Button>
          <Button
            variant="default"
            disabled={!label.trim()}
            isLoading={createCategory.isPending}
            onClick={submit}
          >
            <Check className="w-4 h-4" />
            Ajouter
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}

interface CategoryActionsProps {
  category: ServiceFieldCategory
  canMoveUp: boolean
  canMoveDown: boolean
  isReorderPending: boolean
  onMoveUp: () => void
  onMoveDown: () => void
  hasActiveFields: boolean
  isCategoryMutationPending: boolean
  onDelete: () => void
  onRestore: () => void
}

function CategoryActions({
  category,
  canMoveUp,
  canMoveDown,
  isReorderPending,
  onMoveUp,
  onMoveDown,
  hasActiveFields,
  isCategoryMutationPending,
  onDelete,
  onRestore,
}: CategoryActionsProps) {
  const fixed = category.dateField !== null || category.builtIn !== null
  if (category.archived) {
    return fixed ? null : (
      <RestoreButton
        aria-label="Restaurer la catégorie"
        disabled={isCategoryMutationPending}
        onClick={onRestore}
      />
    )
  }
  return (
    <>
      <MoveButtons
        upLabel="Monter la catégorie"
        downLabel="Descendre la catégorie"
        upDisabled={!canMoveUp || isReorderPending}
        downDisabled={!canMoveDown || isReorderPending}
        onUp={onMoveUp}
        onDown={onMoveDown}
      />
      {!fixed && (
        <>
          <ActionSeparator />
          <IconButton
            danger
            label="Supprimer la catégorie"
            title={
              hasActiveFields
                ? "Déplacez ou supprimez d'abord ses champs"
                : undefined
            }
            disabled={hasActiveFields || isCategoryMutationPending}
            onClick={onDelete}
          >
            <Trash2 className="w-4 h-4" />
          </IconButton>
        </>
      )}
    </>
  )
}

// Ce qu'on glisse : un champ (vers une ligne ou une catégorie du sommaire), ou une catégorie du sommaire.
type Dragged =
  | { kind: 'field'; id: string; categoryId: string }
  | { kind: 'category'; id: string }

const itemLabel = (id: string, field?: ServiceField) =>
  field?.label ?? BUILT_IN_FIELD_LABELS[id] ?? id

const activeCount = (category: ServiceFieldCategory, fields: ServiceField[]) =>
  categoryItems(category, fields).filter((item) => !item.field?.archived)
    .length + (category.dateField ? 1 : 0)

// La date fixe d'un onglet de parcours, telle que la fiche l'affiche : en tête, verrouillée.
function DateRow({ dateField }: { dateField: 'entryDate' | 'exitDate' }) {
  const TypeIcon = SERVICE_FIELD_TYPE_ICONS.date
  return (
    <SettingsRow
      locked
      actions={
        <span
          title="Date fixe de l'onglet : toujours en tête, elle ne se déplace ni ne se supprime"
          className="flex w-8 h-8 items-center justify-center text-[#94a3b8]"
        >
          <Lock aria-label="Date fixe" className="w-3.5 h-3.5" />
        </span>
      }
    >
      <span className="truncate text-[15px] font-medium text-foreground">
        {DATE_FIELD_LABELS[dateField]}
      </span>
      <Tag icon={<TypeIcon aria-hidden="true" className="w-[13px] h-[13px]" />}>
        {SERVICE_FIELD_TYPE_LABELS.date}
      </Tag>
    </SettingsRow>
  )
}

interface SommaireProps {
  categories: ServiceFieldCategory[]
  fields: ServiceField[]
  selectedId?: string
  canManage: boolean
  dragged: Dragged | null
  dropTargetId: string | null
  onSelect: (id: string) => void
  onDragStart: (id: string) => void
  onDragOver: (category: ServiceFieldCategory) => void
  onDragLeave: (category: ServiceFieldCategory) => void
  onDrop: (category: ServiceFieldCategory) => void
  onDragEnd: () => void
}

// Colonne de gauche : les catégories, cibles de dépôt pour changer un champ de catégorie.
function Sommaire({
  categories,
  fields,
  selectedId,
  canManage,
  dragged,
  dropTargetId,
  onSelect,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: SommaireProps) {
  const champGlisse = dragged?.kind === 'field'
  return (
    <nav aria-label="Catégories" className="flex flex-col gap-0.5 lg:w-[240px]">
      <p className="px-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#94a3b8]">
        Catégories
      </p>
      {categories.map((c) => {
        const cible =
          dropTargetId === c.id && !c.archived && dragged?.id !== c.id
        const courante = c.id === selectedId
        const glissable = canManage && !c.archived
        return (
          <button
            key={c.id}
            type="button"
            data-testid="sommaire-categorie"
            aria-current={courante ? 'true' : undefined}
            draggable={glissable}
            onClick={() => onSelect(c.id)}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move'
              onDragStart(c.id)
            }}
            onDragOver={(e) => {
              if (dragged && !c.archived) {
                e.preventDefault()
                onDragOver(c)
              }
            }}
            onDragLeave={() => onDragLeave(c)}
            onDrop={(e) => {
              e.preventDefault()
              onDrop(c)
            }}
            onDragEnd={onDragEnd}
            className={cn(
              'flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-sm border border-transparent cursor-pointer',
              courante
                ? 'bg-primary/10 text-primary-dark font-semibold'
                : 'text-text-dark hover:bg-muted',
              c.archived && 'text-text-light',
              cible &&
                champGlisse &&
                'border-dashed border-primary bg-primary/5 text-primary-dark',
              cible && !champGlisse && 'border-t-primary',
            )}
          >
            <GripVertical
              aria-hidden="true"
              className={cn(
                'w-3.5 h-3.5 shrink-0 text-[#cbd5e1]',
                glissable ? 'cursor-grab' : 'invisible',
              )}
            />
            <span className="flex-1 truncate">{c.label}</span>
            {cible && champGlisse ? (
              <span className="text-[11px] font-semibold">Déposer ici</span>
            ) : (
              <span className="text-xs font-medium text-[#94a3b8] tabular-nums">
                {activeCount(c, fields)}
              </span>
            )}
          </button>
        )
      })}
      {canManage && <AjouterCategorie />}
    </nav>
  )
}

interface ItemRowProps {
  id: string
  field?: ServiceField
  deleted: boolean
  categoryArchived: boolean
  selected: boolean
  canManage: boolean
  isPending: boolean
  drag?: Parameters<typeof SettingsRow>[0]['drag']
  dropHint?: 'before' | 'after'
  dragging?: boolean
  onSelect: () => void
  onRestore: () => void
}

function ItemActions({
  id,
  field,
  deleted,
  categoryArchived,
  canManage,
  isPending,
  onSelect,
  onRestore,
}: Omit<ItemRowProps, 'selected' | 'drag' | 'dropHint' | 'dragging'>) {
  const required = !field && REQUIRED_BUILT_IN_FIELDS.has(id)
  if (deleted) {
    if (!canManage) {
      return null
    }
    return field && categoryArchived ? (
      <span title="Restaurez d'abord sa catégorie">
        <RestoreButton disabled />
      </span>
    ) : (
      <RestoreButton disabled={isPending} onClick={onRestore} />
    )
  }
  return (
    <>
      {required && (
        <span
          title="Champ obligatoire : il se déplace, mais ne se supprime pas"
          className="flex w-8 h-8 items-center justify-center text-[#94a3b8]"
        >
          <Lock aria-label="Obligatoire" className="w-3.5 h-3.5" />
        </span>
      )}
      <IconButton
        label={`Détail de ${itemLabel(id, field)}`}
        onClick={(e) => {
          e.stopPropagation()
          onSelect()
        }}
      >
        <ChevronRight className="w-4 h-4" />
      </IconButton>
    </>
  )
}

function ItemRow(props: ItemRowProps) {
  const { id, field, deleted, selected, drag, dropHint, dragging, onSelect } =
    props
  const TypeIcon = field ? SERVICE_FIELD_TYPE_ICONS[field.type] : null
  return (
    <SettingsRow
      drag={drag}
      deleted={deleted}
      selected={selected}
      dropHint={dropHint}
      dragging={dragging}
      onSelect={deleted ? undefined : onSelect}
      actions={<ItemActions {...props} />}
    >
      <span
        className={cn(
          'truncate text-[15px] font-medium',
          deleted ? 'text-text-light' : 'text-foreground',
        )}
      >
        {itemLabel(id, field)}
      </span>
      {field && TypeIcon && (
        <Tag
          icon={<TypeIcon aria-hidden="true" className="w-[13px] h-[13px]" />}
        >
          {SERVICE_FIELD_TYPE_LABELS[field.type]}
        </Tag>
      )}
      {field?.clinical && (
        <Tag
          variant="primary"
          icon={<Lock aria-hidden="true" className="w-3 h-3" />}
          title="Contenu clinique : masqué aux rôles Secrétariat et Lecture"
        >
          Clinique
        </Tag>
      )}
    </SettingsRow>
  )
}

// Ordre complet des catégories (supprimées comprises, exigé par le back), `id` placé avant `beforeId`.
const categoryOrderWith = (
  categories: ServiceFieldCategory[],
  id: string,
  beforeId: string,
) => {
  const ids = [...categories]
    .sort((a, b) => a.order - b.order)
    .map((c) => c.id)
    .filter((x) => x !== id)
  ids.splice(ids.indexOf(beforeId), 0, id)
  return ids
}

function FichePatientSettings() {
  // L'URL se tape a la main : les actions d'ecriture se gardent aussi ici, pas que dans le menu.
  const canManage = useCan('patient-form:write')
  const [showDeleted, setShowDeleted] = useState(false)
  const { fields } = useServiceFieldsQuery()
  const { categories } = useServiceFieldCategoriesQuery()
  const { update, reorder, updateCategory, reorderCategories, moveBuiltIn } =
    useServiceFieldMutations()
  const { toast } = useToast()
  const [dragged, setDragged] = useState<Dragged | null>(null)
  const [dropTargetId, setDropTargetId] = useState<string | null>(null)
  // Ligne survolée pendant le glisser d'un champ : repère de l'endroit où il atterrira.
  const [overRowId, setOverRowId] = useState<string | null>(null)
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null,
  )
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const homeCategory = (key: string) =>
    categories.find((c) => c.builtIn === BUILT_IN_HOME[key])
  const hidden = hiddenBuiltIns(categories).filter(homeCategory)
  const [deleteFieldTarget, setDeleteFieldTarget] =
    useState<ServiceField | null>(null)
  const [deleteCategoryTarget, setDeleteCategoryTarget] =
    useState<ServiceFieldCategory | null>(null)

  const activeCategories = categories
    .filter((c) => !c.archived)
    .sort((a, b) => a.order - b.order)
  // La bascule « Supprimés » révèle aussi les catégories supprimées, sinon leur « Restaurer » serait inatteignable.
  const shownCategories = [
    ...activeCategories,
    ...(showDeleted ? categories.filter((c) => c.archived) : []),
  ].sort((a, b) => a.order - b.order)
  const category =
    shownCategories.find((c) => c.id === selectedCategoryId) ??
    shownCategories[0]

  const isField = (id: string) => fields.some((f) => f.id === id)

  // Change un champ (ajouté ou natif) de catégorie ; le back le range en fin de catégorie.
  const moveToCategory = (id: string, categoryId: string) =>
    isField(id)
      ? update.mutateAsync({ id, categoryId })
      : moveBuiltIn.mutateAsync({ key: id, categoryId })

  const moveField = (
    target: ServiceFieldCategory,
    currentId: string,
    direction: 'up' | 'down',
  ) => {
    const all = categoryItems(target, fields)
    const active = all.filter((item) => !item.field?.archived)
    const index = active.findIndex((item) => item.id === currentId)
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= active.length) {
      return
    }
    // L'ordre envoye porte tous les elements de la categorie : champs natifs, actifs ET supprimes (back).
    const ids = all.map((item) => item.id)
    const i = ids.indexOf(currentId)
    const j = ids.indexOf(active[targetIndex].id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    reorder.mutate({ categoryId: target.id, ids })
  }

  // Change d'onglet si besoin, puis place l'élément avant (ou après, en descendant) la ligne visée.
  const dropOn = async (target: ServiceFieldCategory, targetId?: string) => {
    const source = dragged
    setDragged(null)
    if (source?.kind !== 'field' || source.id === targetId) {
      return
    }
    const sourceItems = categoryItems(
      categories.find((c) => c.id === source.categoryId) ?? target,
      fields,
    ).map((item) => item.id)
    if (source.categoryId !== target.id) {
      await moveToCategory(source.id, target.id)
    }
    if (!targetId) {
      return
    }
    const ids = categoryItems(target, fields)
      .map((item) => item.id)
      .filter((id) => id !== source.id)
    const after =
      source.categoryId === target.id &&
      sourceItems.indexOf(source.id) < sourceItems.indexOf(targetId)
    ids.splice(ids.indexOf(targetId) + (after ? 1 : 0), 0, source.id)
    reorder.mutate({ categoryId: target.id, ids })
  }

  // Dépôt sur une catégorie du sommaire : un champ y part (avec « Annuler »), une catégorie s'y insère.
  const dropOnSommaire = async (target: ServiceFieldCategory) => {
    const source = dragged
    setDragged(null)
    setDropTargetId(null)
    setOverRowId(null)
    if (!source || target.archived) {
      return
    }
    if (source.kind === 'category') {
      if (source.id !== target.id) {
        reorderCategories.mutate({
          ids: categoryOrderWith(categories, source.id, target.id),
        })
      }
      return
    }
    if (source.categoryId === target.id) {
      return
    }
    const label = itemLabel(
      source.id,
      fields.find((f) => f.id === source.id),
    )
    await moveToCategory(source.id, target.id)
    if (selectedItemId === source.id) {
      setSelectedItemId(null)
    }
    const { dismiss } = toast({
      title: `${label} déplacé dans ${target.label}`,
      severity: TOAST_SEVERITY.SUCCESS,
      action: (
        <Button
          variant="none"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={() => {
            dismiss()
            void moveToCategory(source.id, source.categoryId)
          }}
        >
          Annuler
        </Button>
      ),
    })
  }

  const rowDrag = (target: ServiceFieldCategory, id: string) =>
    canManage && !target.archived && !showDeleted
      ? {
          onDragStart: (e: DragEvent<HTMLLIElement>) => {
            e.dataTransfer.effectAllowed = 'move'
            poserImageDeGlisser(
              e.dataTransfer,
              itemLabel(
                id,
                fields.find((f) => f.id === id),
              ),
            )
            setDragged({ kind: 'field', id, categoryId: target.id })
          },
          onDragOver: (e: DragEvent<HTMLLIElement>) => {
            e.preventDefault()
            setOverRowId(id)
          },
          onDrop: (e: DragEvent<HTMLLIElement>) => {
            e.preventDefault()
            e.stopPropagation()
            setOverRowId(null)
            void dropOn(target, id)
          },
          onDragEnd: () => {
            setDragged(null)
            setDropTargetId(null)
            setOverRowId(null)
          },
        }
      : undefined

  const moveCategory = (currentId: string, direction: 'up' | 'down') => {
    const index = activeCategories.findIndex((c) => c.id === currentId)
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= activeCategories.length) {
      return
    }
    // Jeu complet envoye, categories supprimees comprises (back).
    const all = [...categories].sort((a, b) => a.order - b.order)
    const ids = all.map((c) => c.id)
    const i = ids.indexOf(currentId)
    const j = ids.indexOf(activeCategories[targetIndex].id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    reorderCategories.mutate({ ids })
  }

  const selectCategory = (id: string) => {
    setSelectedCategoryId(id)
    setSelectedItemId(null)
  }

  return (
    <DashboardLayout>
      <div className="flex-1 min-h-0 bg-background rounded-lg flex flex-col w-full gap-5 overflow-y-auto">
        <SettingsPageHeader
          title="Fiche patient"
          subtitle="Champs remplis sur la fiche de chaque patient du service."
          showDeleted={showDeleted}
          onShowDeletedChange={(checked) => {
            setShowDeleted(checked)
            setSelectedItemId(null)
          }}
          deletedCount={fields.filter((f) => f.archived).length + hidden.length}
        />

        {showDeleted && (
          <DeletedBanner>
            Vous voyez les champs supprimés. Les patients qui les portent
            conservent leur valeur.
          </DeletedBanner>
        )}

        <div className="flex flex-col lg:flex-row gap-5 items-start">
          <Sommaire
            categories={shownCategories}
            fields={fields}
            selectedId={category?.id}
            canManage={canManage}
            dragged={dragged}
            dropTargetId={dropTargetId}
            onSelect={selectCategory}
            onDragStart={(id) => setDragged({ kind: 'category', id })}
            onDragOver={(c) => {
              setDropTargetId(c.id)
              setOverRowId(null)
            }}
            onDragLeave={(c) =>
              setDropTargetId((current) => (current === c.id ? null : current))
            }
            onDrop={(c) => void dropOnSommaire(c)}
            onDragEnd={() => {
              setDragged(null)
              setDropTargetId(null)
              setOverRowId(null)
            }}
          />
          {category && (
            <CategorieOuverte
              key={category.id}
              category={category}
              fields={fields}
              hidden={hidden}
              homeCategory={homeCategory}
              showDeleted={showDeleted}
              canManage={canManage}
              activeCategories={activeCategories}
              categories={categories}
              selectedItemId={selectedItemId}
              onSelectItem={setSelectedItemId}
              dragged={dragged}
              overRowId={overRowId}
              dropOn={dropOn}
              rowDrag={rowDrag}
              moveField={moveField}
              moveCategory={moveCategory}
              onDeleteField={setDeleteFieldTarget}
              onDeleteCategory={setDeleteCategoryTarget}
              onFollowMove={(target) => setSelectedCategoryId(target)}
              isReorderPending={reorder.isPending}
              isReorderCategoriesPending={reorderCategories.isPending}
            />
          )}
        </div>

        <ConfirmDeleteForm
          open={!!deleteFieldTarget}
          setOpen={(open) => {
            if (!open) {
              setDeleteFieldTarget(null)
            }
          }}
          onConfirm={() => {
            if (deleteFieldTarget) {
              update.mutate({ id: deleteFieldTarget.id, archived: true })
              if (selectedItemId === deleteFieldTarget.id) {
                setSelectedItemId(null)
              }
            }
            setDeleteFieldTarget(null)
          }}
          loading={update.isPending}
          title="Supprimer le champ"
          description="Il sort de la fiche. Les patients qui le portent conservent leur valeur, et il se restaure depuis le filtre « Supprimés »."
        />

        <ConfirmDeleteForm
          open={!!deleteCategoryTarget}
          setOpen={(open) => {
            if (!open) {
              setDeleteCategoryTarget(null)
            }
          }}
          onConfirm={() => {
            if (deleteCategoryTarget) {
              updateCategory.mutate({
                id: deleteCategoryTarget.id,
                archived: true,
              })
            }
            setDeleteCategoryTarget(null)
          }}
          loading={updateCategory.isPending}
          title="Supprimer la catégorie"
          description="Ses champs doivent déjà être déplacés ou supprimés. Elle se restaure depuis le filtre « Supprimés »."
        />
      </div>
    </DashboardLayout>
  )
}

interface CategorieOuverteProps {
  category: ServiceFieldCategory
  fields: ServiceField[]
  hidden: string[]
  homeCategory: (key: string) => ServiceFieldCategory | undefined
  showDeleted: boolean
  canManage: boolean
  activeCategories: ServiceFieldCategory[]
  categories: ServiceFieldCategory[]
  selectedItemId: string | null
  onSelectItem: (id: string | null) => void
  dragged: Dragged | null
  overRowId: string | null
  dropOn: (target: ServiceFieldCategory, targetId?: string) => Promise<void>
  rowDrag: (
    target: ServiceFieldCategory,
    id: string,
  ) => ItemRowProps['drag'] | undefined
  moveField: (
    target: ServiceFieldCategory,
    id: string,
    direction: 'up' | 'down',
  ) => void
  moveCategory: (id: string, direction: 'up' | 'down') => void
  onDeleteField: (field: ServiceField) => void
  onDeleteCategory: (category: ServiceFieldCategory) => void
  onFollowMove: (categoryId: string) => void
  // Mutations portées par l'écran : leur état « en cours » désactive les flèches.
  isReorderPending: boolean
  isReorderCategoriesPending: boolean
}

// Colonnes du centre et de droite : les champs de la catégorie choisie, et le détail du champ choisi.
function CategorieOuverte({
  category,
  fields,
  hidden,
  homeCategory,
  showDeleted,
  canManage,
  activeCategories,
  categories,
  selectedItemId,
  onSelectItem,
  dragged,
  overRowId,
  dropOn,
  rowDrag,
  moveField,
  moveCategory,
  onDeleteField,
  onDeleteCategory,
  onFollowMove,
  isReorderPending,
  isReorderCategoriesPending,
}: CategorieOuverteProps) {
  const { update, updateCategory, moveBuiltIn } = useServiceFieldMutations()
  const items = categoryItems(category, fields)
  // Un champ natif retiré se montre, avec « Restaurer », dans son onglet d'origine.
  const shownItems: CategoryItem[] = showDeleted
    ? [
        ...items.filter((item) => item.field?.archived),
        ...hidden
          .filter((key) => homeCategory(key)?.id === category.id)
          .map((key) => ({ id: key, order: 0, field: undefined })),
      ]
    : items.filter((item) => !item.field?.archived)
  const active = items.filter((item) => !item.field?.archived)
  const categoryIndex = activeCategories.findIndex((c) => c.id === category.id)
  const n = active.length
  // La date fixe compte comme un champ affiché, mais ne bloque pas la suppression (catégorie fixe).
  const dateRow = !showDeleted && category.dateField ? category.dateField : null
  const shownCount = activeCount(category, fields)
  const selectedIndex = active.findIndex((item) => item.id === selectedItemId)
  const selected =
    !showDeleted && selectedIndex >= 0 ? active[selectedIndex] : undefined

  // Même règle que le dépôt : dans sa catégorie, un champ qui descend se place après la ligne visée.
  const dropHint = (id: string): 'before' | 'after' | undefined => {
    if (dragged?.kind !== 'field' || id !== overRowId || id === dragged.id) {
      return undefined
    }
    const ids = items.map((item) => item.id)
    return dragged.categoryId === category.id &&
      ids.indexOf(dragged.id) < ids.indexOf(id)
      ? 'after'
      : 'before'
  }

  const restore = (item: CategoryItem) =>
    item.field
      ? update.mutate({ id: item.field.id, archived: false })
      : moveBuiltIn.mutate({ key: item.id, categoryId: category.id })

  return (
    <>
      {/* Déposer sur la carte (hors ligne) range l'élément en fin d'onglet. */}
      <fieldset
        aria-label={category.label}
        className="min-w-0 flex-1 w-full lg:flex-[3]"
        onDragOver={(e) => dragged?.kind === 'field' && e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          void dropOn(category)
        }}
      >
        <SettingsCard
          title={category.label}
          onRename={
            canManage
              ? (label) => updateCategory.mutate({ id: category.id, label })
              : undefined
          }
          renameLabel="Renommer la catégorie"
          inputLabel="Libellé de la catégorie"
          count={`${shownCount} champ${shownCount > 1 ? 's' : ''}`}
          actions={
            canManage && (
              <CategoryActions
                category={category}
                canMoveUp={categoryIndex > 0}
                canMoveDown={categoryIndex < activeCategories.length - 1}
                isReorderPending={isReorderCategoriesPending}
                onMoveUp={() => moveCategory(category.id, 'up')}
                onMoveDown={() => moveCategory(category.id, 'down')}
                hasActiveFields={n > 0}
                isCategoryMutationPending={updateCategory.isPending}
                onDelete={() => onDeleteCategory(category)}
                onRestore={() =>
                  updateCategory.mutate({ id: category.id, archived: false })
                }
              />
            )
          }
          empty={
            shownItems.length === 0 && !dateRow
              ? showDeleted
                ? 'Aucun champ supprimé'
                : 'Aucun champ'
              : undefined
          }
          footer={
            canManage &&
            !category.archived &&
            !showDeleted && (
              <ServiceFieldForm
                categoryId={category.id}
                trigger={<CardFooterButton>Ajouter un champ</CardFooterButton>}
              />
            )
          }
        >
          <ul>
            {dateRow && <DateRow dateField={dateRow} />}
            {shownItems.map((item) => (
              <ItemRow
                key={item.id}
                id={item.id}
                field={item.field}
                deleted={showDeleted}
                categoryArchived={category.archived}
                selected={item.id === selected?.id}
                canManage={canManage}
                isPending={update.isPending || moveBuiltIn.isPending}
                drag={rowDrag(category, item.id)}
                dropHint={dropHint(item.id)}
                dragging={dragged?.kind === 'field' && dragged.id === item.id}
                onSelect={() => onSelectItem(item.id)}
                onRestore={() => restore(item)}
              />
            ))}
          </ul>
        </SettingsCard>
      </fieldset>

      {selected && canManage && (
        <DetailChampFiche
          key={selected.id}
          itemId={selected.id}
          field={selected.field}
          categoryId={category.id}
          categories={categories}
          canMoveUp={selectedIndex > 0}
          canMoveDown={selectedIndex < n - 1}
          isReorderPending={isReorderPending}
          onMoveUp={() => moveField(category, selected.id, 'up')}
          onMoveDown={() => moveField(category, selected.id, 'down')}
          onClose={() => onSelectItem(null)}
          onDelete={() => {
            if (selected.field) {
              onDeleteField(selected.field)
            } else {
              moveBuiltIn.mutate({ key: selected.id, categoryId: null })
              onSelectItem(null)
            }
          }}
          onMoved={onFollowMove}
        />
      )}
    </>
  )
}
