import { createFileRoute, redirect } from '@tanstack/react-router'
import {
  ArrowRightLeft,
  Check,
  Lock,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { useState } from 'react'

import { ConfirmDeleteForm } from '@/components/custom/popup/confirmDeleteForm.tsx'
import ServiceFieldForm from '@/components/custom/popup/serviceFieldForm.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import {
  ActionSeparator,
  IconButton,
  MoveButtons,
  RestoreButton,
} from '@/components/settings/iconButton.tsx'
import {
  CardFooterButton,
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
  PopoverContent,
  PopoverMenuItem,
  PopoverRoot,
  PopoverTrigger,
} from '@/components/ui/popover.tsx'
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
import { can, useCan } from '@/hooks/useCan.ts'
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
  categoryItems,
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
        <Button variant="default" onClick={() => setOpen(true)}>
          <Plus className="w-4 h-4" />
          Ajouter une catégorie
        </Button>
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

type RowDrag = NonNullable<Parameters<typeof SettingsRow>[0]['drag']>

interface FieldRowProps {
  drag?: RowDrag
  field: ServiceField
  categoryId: string
  categoryArchived: boolean
  canManage: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  isReorderPending: boolean
  onMoveUp: () => void
  onMoveDown: () => void
  isUpdatePending: boolean
  onDelete: () => void
  onRestore: () => void
}

function FieldRowActions({
  field,
  categoryId,
  categoryArchived,
  canMoveUp,
  canMoveDown,
  isReorderPending,
  onMoveUp,
  onMoveDown,
  isUpdatePending,
  onDelete,
  onRestore,
}: Omit<FieldRowProps, 'canManage'>) {
  if (field.archived) {
    return categoryArchived ? (
      <span title="Restaurez d'abord sa catégorie">
        <RestoreButton disabled />
      </span>
    ) : (
      <RestoreButton disabled={isUpdatePending} onClick={onRestore} />
    )
  }
  return (
    <>
      <MoveButtons
        upDisabled={!canMoveUp || isReorderPending}
        downDisabled={!canMoveDown || isReorderPending}
        onUp={onMoveUp}
        onDown={onMoveDown}
      />
      <ActionSeparator />
      <ServiceFieldForm
        categoryId={categoryId}
        field={field}
        trigger={
          <IconButton label="Modifier">
            <Pencil className="w-4 h-4 text-text-dark" />
          </IconButton>
        }
      />
      <IconButton danger label="Supprimer" onClick={onDelete}>
        <Trash2 className="w-4 h-4" />
      </IconButton>
    </>
  )
}

function FieldRow({ canManage, drag, ...props }: FieldRowProps) {
  const { field } = props
  const TypeIcon = SERVICE_FIELD_TYPE_ICONS[field.type]
  return (
    <SettingsRow
      drag={drag}
      deleted={field.archived}
      actions={canManage && <FieldRowActions {...props} />}
    >
      <span
        className={cn(
          'truncate text-[15px] font-medium',
          field.archived ? 'text-text-light' : 'text-foreground',
        )}
      >
        {field.label}
      </span>
      <Tag icon={<TypeIcon aria-hidden="true" className="w-[13px] h-[13px]" />}>
        {SERVICE_FIELD_TYPE_LABELS[field.type]}
      </Tag>
      {field.clinical && (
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

// Liste des onglets vers lesquels envoyer un champ natif.
function MoveToMenu({
  targets,
  onSelect,
}: {
  targets: ServiceFieldCategory[]
  onSelect: (categoryId: string) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <PopoverRoot open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <IconButton label="Changer d'onglet" disabled={targets.length === 0}>
          <ArrowRightLeft className="w-4 h-4 text-text-dark" />
        </IconButton>
      </PopoverTrigger>
      <PopoverContent align="end">
        {targets.map((c) => (
          <PopoverMenuItem
            key={c.id}
            onClick={() => {
              setOpen(false)
              onSelect(c.id)
            }}
          >
            {c.label}
          </PopoverMenuItem>
        ))}
      </PopoverContent>
    </PopoverRoot>
  )
}

interface BuiltInRowProps {
  fieldKey: string
  hidden: boolean
  canManage: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  isPending: boolean
  targets: ServiceFieldCategory[]
  drag?: RowDrag
  onMoveUp: () => void
  onMoveDown: () => void
  onMoveTo: (categoryId: string) => void
  onHide: () => void
  onRestore: () => void
}

// Champ natif : libellé figé ; il change d'onglet, et se retire de la fiche s'il n'est pas obligatoire.
function BuiltInRow({
  fieldKey,
  hidden,
  canManage,
  canMoveUp,
  canMoveDown,
  isPending,
  targets,
  drag,
  onMoveUp,
  onMoveDown,
  onMoveTo,
  onHide,
  onRestore,
}: BuiltInRowProps) {
  const required = REQUIRED_BUILT_IN_FIELDS.has(fieldKey)
  const actions = hidden ? (
    <RestoreButton disabled={isPending} onClick={onRestore} />
  ) : (
    <>
      <MoveButtons
        upDisabled={!canMoveUp || isPending}
        downDisabled={!canMoveDown || isPending}
        onUp={onMoveUp}
        onDown={onMoveDown}
      />
      <ActionSeparator />
      <MoveToMenu targets={targets} onSelect={onMoveTo} />
      {!required && (
        <IconButton danger label="Supprimer" onClick={onHide}>
          <Trash2 className="w-4 h-4" />
        </IconButton>
      )}
    </>
  )
  return (
    <SettingsRow drag={drag} deleted={hidden} actions={canManage && actions}>
      <span
        className={cn(
          'truncate text-[15px] font-medium',
          hidden ? 'text-text-light' : 'text-foreground',
        )}
      >
        {BUILT_IN_FIELD_LABELS[fieldKey] ?? fieldKey}
      </span>
      {required && (
        <Tag
          icon={<Lock aria-hidden="true" className="w-3 h-3" />}
          title="Champ obligatoire : il se déplace, mais ne se supprime pas"
        >
          Obligatoire
        </Tag>
      )}
    </SettingsRow>
  )
}

function FichePatientSettings() {
  // L'URL se tape a la main : les actions d'ecriture se gardent aussi ici, pas que dans le menu.
  const canManage = useCan('patient-form:write')
  const [showDeleted, setShowDeleted] = useState(false)
  const { fields } = useServiceFieldsQuery()
  const { categories } = useServiceFieldCategoriesQuery()
  const { update, reorder, updateCategory, reorderCategories, moveBuiltIn } =
    useServiceFieldMutations()
  const [dragged, setDragged] = useState<{
    id: string
    categoryId: string
  } | null>(null)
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

  const moveField = (
    category: ServiceFieldCategory,
    currentId: string,
    direction: 'up' | 'down',
  ) => {
    const all = categoryItems(category, fields)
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
    reorder.mutate({ categoryId: category.id, ids })
  }

  // Change d'onglet si besoin, puis place l'élément avant (ou après, en descendant) la ligne visée.
  const dropOn = async (target: ServiceFieldCategory, targetId?: string) => {
    const source = dragged
    setDragged(null)
    if (!source || source.id === targetId) {
      return
    }
    const sourceItems = categoryItems(
      categories.find((c) => c.id === source.categoryId) ?? target,
      fields,
    ).map((item) => item.id)
    if (source.categoryId !== target.id) {
      if (fields.some((f) => f.id === source.id)) {
        await update.mutateAsync({ id: source.id, categoryId: target.id })
      } else {
        await moveBuiltIn.mutateAsync({ key: source.id, categoryId: target.id })
      }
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

  const rowDrag = (
    category: ServiceFieldCategory,
    id: string,
  ): RowDrag | undefined =>
    canManage && !category.archived && !showDeleted
      ? {
          onDragStart: (e) => {
            e.dataTransfer.effectAllowed = 'move'
            setDragged({ id, categoryId: category.id })
          },
          onDragOver: (e) => e.preventDefault(),
          onDrop: (e) => {
            e.preventDefault()
            e.stopPropagation()
            void dropOn(category, id)
          },
          onDragEnd: () => setDragged(null),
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

  return (
    <DashboardLayout>
      <div className="flex-1 min-h-0 bg-background rounded-lg flex flex-col w-full gap-5 overflow-y-auto">
        <SettingsPageHeader
          title="Fiche patient"
          subtitle="Champs remplis sur la fiche de chaque patient du service."
          showDeleted={showDeleted}
          onShowDeletedChange={setShowDeleted}
          deletedCount={fields.filter((f) => f.archived).length + hidden.length}
          action={canManage && <AjouterCategorie />}
        />

        {showDeleted && (
          <DeletedBanner>
            Vous voyez les champs supprimés. Les patients qui les portent
            conservent leur valeur.
          </DeletedBanner>
        )}

        {shownCategories.map((category) => {
          const categoryId = category.id
          const items = categoryItems(category, fields)
          // Un champ natif retiré se montre, avec « Restaurer », dans son onglet d'origine.
          const shownItems = showDeleted
            ? [
                ...items.filter((item) => item.field?.archived),
                ...hidden
                  .filter((key) => homeCategory(key)?.id === categoryId)
                  .map((key) => ({ id: key, order: 0, field: undefined })),
              ]
            : items.filter((item) => !item.field?.archived)
          const activeInCategory = items.filter((item) => !item.field?.archived)
          const categoryIndex = activeCategories.findIndex(
            (c) => c.id === categoryId,
          )
          const n = activeInCategory.length

          return (
            // Déposer sur la carte (hors ligne) range l'élément en fin d'onglet.
            <fieldset
              aria-label={category.label}
              className="min-w-0"
              key={categoryId}
              onDragOver={(e) => dragged && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                void dropOn(category)
              }}
            >
              <SettingsCard
                title={category.label}
                onRename={
                  canManage
                    ? (label) =>
                        updateCategory.mutate({ id: categoryId, label })
                    : undefined
                }
                renameLabel="Renommer la catégorie"
                inputLabel="Libellé de la catégorie"
                count={`${n} champ${n > 1 ? 's' : ''}`}
                actions={
                  canManage && (
                    <CategoryActions
                      category={category}
                      canMoveUp={categoryIndex > 0}
                      canMoveDown={categoryIndex < activeCategories.length - 1}
                      isReorderPending={reorderCategories.isPending}
                      onMoveUp={() => moveCategory(categoryId, 'up')}
                      onMoveDown={() => moveCategory(categoryId, 'down')}
                      hasActiveFields={n > 0}
                      isCategoryMutationPending={updateCategory.isPending}
                      onDelete={() => setDeleteCategoryTarget(category)}
                      onRestore={() =>
                        updateCategory.mutate({
                          id: categoryId,
                          archived: false,
                        })
                      }
                    />
                  )
                }
                empty={
                  shownItems.length === 0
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
                      categoryId={categoryId}
                      trigger={
                        <CardFooterButton>Ajouter un champ</CardFooterButton>
                      }
                    />
                  )
                }
              >
                <ul>
                  {shownItems.map(({ id, field: f }) => {
                    const index = activeInCategory.findIndex((x) => x.id === id)
                    if (!f) {
                      return (
                        <BuiltInRow
                          key={id}
                          fieldKey={id}
                          hidden={showDeleted}
                          canManage={canManage}
                          canMoveUp={index > 0}
                          canMoveDown={index < n - 1}
                          isPending={reorder.isPending || moveBuiltIn.isPending}
                          targets={activeCategories.filter(
                            (c) => c.id !== categoryId,
                          )}
                          drag={rowDrag(category, id)}
                          onMoveUp={() => moveField(category, id, 'up')}
                          onMoveDown={() => moveField(category, id, 'down')}
                          onMoveTo={(target) =>
                            moveBuiltIn.mutate({ key: id, categoryId: target })
                          }
                          onHide={() =>
                            moveBuiltIn.mutate({ key: id, categoryId: null })
                          }
                          onRestore={() =>
                            moveBuiltIn.mutate({ key: id, categoryId })
                          }
                        />
                      )
                    }
                    return (
                      <FieldRow
                        key={f.id}
                        drag={rowDrag(category, f.id)}
                        field={f}
                        categoryId={categoryId}
                        categoryArchived={category.archived}
                        canManage={canManage}
                        canMoveUp={index > 0}
                        canMoveDown={index < n - 1}
                        isReorderPending={reorder.isPending}
                        onMoveUp={() => moveField(category, f.id, 'up')}
                        onMoveDown={() => moveField(category, f.id, 'down')}
                        isUpdatePending={update.isPending}
                        onDelete={() => setDeleteFieldTarget(f)}
                        onRestore={() =>
                          update.mutate({ id: f.id, archived: false })
                        }
                      />
                    )
                  })}
                </ul>
              </SettingsCard>
            </fieldset>
          )
        })}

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
