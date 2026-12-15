import { Button } from '@etepea/ui/button'
import { EtiquettesTronquees } from '@etepea/ui/etiquette'
import {
  Popup,
  PopupBody,
  PopupContent,
  PopupFooter,
  PopupHeader,
  PopupTitle,
} from '@etepea/ui/popup'
import type { Features } from '@etepea/ui/table/features'
import ReactTable from '@etepea/ui/table/reactTable'
import { createColumnHelper } from '@tanstack/react-table'
import { Check, Pencil, Plus, Trash, Undo2, X } from 'lucide-react'
import { useMemo, useState } from 'react'

import { SLOT_DURATION_OPTIONS } from '@/constants/slot.constant.ts'
import {
  NO_THEMATIC_ROLE,
  THEMATIC_ROLE,
  THEMATIC_ROLE_OPTIONS,
  type ThematicRole,
} from '@/constants/thematic.constant.ts'
import { useAppForm } from '@/hooks/formConfig.tsx'
import {
  useSaveSubThematic,
  useSubThematicQueries,
} from '@/queries/useSubThematic.ts'
import { useThematicQueries } from '@/queries/useThematic.ts'
import type { SubThematic } from '@/types/thematic.ts'
import { EditSheet } from '../custom/sheet/editSheet.tsx'
import { ThematicRoleHelp } from '../custom/thematicRoleHelp.tsx'
import { VueSupprimesToggle } from './vueSupprimesToggle.tsx'

const columnHelper = createColumnHelper<Features, SubThematic>()

// Sous-thématiques du service : nom, durée (découpe des créneaux individuels), rôle ARS, thématiques.
export function SubThematicsSection({ canManage }: { canManage: boolean }) {
  const [showArchived, setShowArchived] = useState(false)
  const { subThematics, isPending } = useSubThematicQueries(showArchived)
  const save = useSaveSubThematic()
  // `null` : fermé ; `{}` : création.
  const [editing, setEditing] = useState<Partial<SubThematic> | null>(null)

  const rows = useMemo(
    () =>
      [...(subThematics ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name, 'fr'),
      ),
    [subThematics],
  )

  const columns = useMemo(
    () => [
      columnHelper.accessor('name', { header: 'Nom' }),
      columnHelper.display({
        id: 'duration',
        header: 'Durée',
        size: 120,
        cell: ({ row }) => `${row.original.duration} minutes`,
      }),
      columnHelper.display({
        id: 'role',
        header: 'Rôle',
        size: 160,
        cell: ({ row }) =>
          row.original.role ? THEMATIC_ROLE[row.original.role] : '—',
      }),
      columnHelper.display({
        id: 'thematics',
        header: 'Thématiques',
        size: 300,
        cell: ({ row }) => (
          <EtiquettesTronquees items={row.original.thematics} />
        ),
      }),
      ...(canManage
        ? [
            columnHelper.display({
              id: 'actions',
              header: '',
              size: 60,
              meta: { align: 'right' },
              cell: ({ row }) => {
                const { id } = row.original
                return showArchived ? (
                  <Button
                    variant="outline"
                    size="icon"
                    title="Restaurer"
                    onClick={() => save.mutate({ id, archived: false })}
                  >
                    <Undo2 className="w-3 h-3" />
                  </Button>
                ) : (
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      title="Modifier la sous-thématique"
                      onClick={() => setEditing(row.original)}
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      title="Supprimer"
                      onClick={() => save.mutate({ id, archived: true })}
                    >
                      <Trash className="w-3 h-3 text-destructive" />
                    </Button>
                  </div>
                )
              },
            }),
          ]
        : []),
    ],
    [canManage, showArchived, save],
  )

  return (
    <section className="flex flex-1 min-h-0 flex-col gap-4">
      <div className="flex justify-end items-center gap-3">
        <div className="flex items-center gap-3">
          <VueSupprimesToggle
            showDeleted={showArchived}
            onShowDeletedChange={setShowArchived}
            feminin
            label="Sous-thématiques à afficher"
          />
          {canManage && !showArchived && (
            <Button onClick={() => setEditing({})}>
              <Plus className="w-4 h-4" />
              Ajouter une sous-thématique
            </Button>
          )}
        </div>
      </div>
      <ReactTable<SubThematic>
        data={rows}
        columns={columns}
        filterId="sub-thematic"
        isLoading={isPending}
        virtualize={false}
        onRowClick={
          canManage && !showArchived ? (row) => setEditing(row) : undefined
        }
      />
      {editing && (
        <SubThematicForm
          key={editing.id ?? 'new'}
          subThematic={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}

function SubThematicForm({
  subThematic,
  onClose,
}: {
  subThematic: Partial<SubThematic>
  onClose: () => void
}) {
  const save = useSaveSubThematic()
  const { thematics } = useThematicQueries()
  const thematicOptions = useMemo(
    () =>
      (thematics ?? [])
        .filter((t) => !t.internal)
        .map((t) => ({ value: t.id, label: t.name }))
        .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    [thematics],
  )
  const form = useAppForm({
    defaultValues: {
      name: subThematic.name ?? '',
      duration: subThematic.duration ?? 15,
      role: subThematic.role ?? NO_THEMATIC_ROLE,
      thematicIDs: subThematic.thematics?.map((t) => t.id) ?? [],
    },
    onSubmit: ({ value }) =>
      save.mutate(
        {
          id: subThematic.id,
          name: value.name.trim(),
          duration: Number(value.duration),
          role:
            value.role === NO_THEMATIC_ROLE
              ? null
              : (value.role as ThematicRole),
          thematicIDs: value.thematicIDs,
        },
        { onSuccess: onClose },
      ),
  })

  const fields = (
    <div className="space-y-4">
      <form.AppField
        name="name"
        validators={{
          onSubmit: ({ value }) =>
            value.trim() ? undefined : 'Le nom est nécessaire',
        }}
      >
        {(field) => <field.Input label="Nom" />}
      </form.AppField>
      <form.AppField name="duration">
        {(field) => (
          <field.Select
            options={SLOT_DURATION_OPTIONS}
            label="Durée d'un rendez-vous"
            clearable={false}
          />
        )}
      </form.AppField>
      <form.AppField name="thematicIDs">
        {(field) => (
          <field.MultiSelect
            label="Thématiques"
            options={thematicOptions}
            placeholder="Sélectionner des thématiques"
          />
        )}
      </form.AppField>
      <form.AppField name="role">
        {(field) => (
          <field.Select
            options={THEMATIC_ROLE_OPTIONS}
            label="Rôle dans les indicateurs"
            hint={<ThematicRoleHelp />}
            clearable={false}
          />
        )}
      </form.AppField>
    </div>
  )

  // Modification en panneau latéral, création en popup, comme les autres référentiels.
  if (subThematic.id) {
    return (
      <EditSheet
        open={true}
        onOpenChange={(open) => !open && onClose()}
        title="Modifier la sous-thématique"
        onSave={() => form.handleSubmit()}
        saving={save.isPending}
      >
        {fields}
      </EditSheet>
    )
  }

  return (
    <Popup modal={true} open={true} onOpenChange={(open) => !open && onClose()}>
      <PopupContent>
        <PopupHeader>
          <PopupTitle className="font-bold text-xl">
            Nouvelle sous-thématique
          </PopupTitle>
        </PopupHeader>
        <PopupBody>{fields}</PopupBody>
        <PopupFooter>
          <Button variant="outline" onClick={onClose}>
            <X className="w-4 h-4" />
            Annuler
          </Button>
          <Button
            variant="default"
            isLoading={save.isPending}
            onClick={() => form.handleSubmit()}
          >
            <Check className="w-4 h-4" />
            Enregistrer
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}
