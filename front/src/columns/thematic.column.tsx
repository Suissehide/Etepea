import { createColumnHelper } from '@tanstack/react-table'
import { Pencil, Trash, Trash2, Undo2 } from 'lucide-react'

import { EtiquettesTronquees } from '../components/table/etiquette.tsx'
import type { Features } from '../components/table/features.ts'
import { Button } from '../components/ui/button.tsx'
import { THEMATIC_ROLE } from '../constants/thematic.constant.ts'
import type { Thematic } from '../types/thematic.ts'

const columnHelper = createColumnHelper<Features, Thematic>()

type ThematicActions = {
  onEdit: (thematic: Thematic) => void
  onArchive: (id: string) => void
  onRestore: (id: string) => void
  onDeleteForever: (id: string) => void
  // Les archivees se consultent dans la meme table : seules les actions
  // changent, une archivee ne se reedite pas.
  archived: boolean
  subThematicsByThematic: Map<string, { id: string; name: string }[]>
  // L'écran reste consultable par lecture seule ; sans `thematics:write`,
  // les actions d'écriture ne doivent pas apparaître (le menu n'est pas la
  // seule barrière, une URL se tape à la main).
  canManage: boolean
}

export const getThematicColumns = ({
  onArchive,
  onRestore,
  onDeleteForever,
  archived,
  subThematicsByThematic,
  canManage,
  onEdit,
}: ThematicActions) => {
  const columns = [
    columnHelper.accessor('name', {
      header: 'Nom',
    }),
    columnHelper.display({
      id: 'duration',
      header: 'Durée',
      size: 120,
      cell: ({ row }) => {
        const duration = row.original.duration
        return duration ? `${duration} minutes` : '—'
      },
    }),
    columnHelper.display({
      id: 'pdfNotice',
      header: 'Consigne PDF',
      size: 280,
      cell: ({ row }) => {
        const notice = row.original.pdfNotice
        if (!notice) {
          return '—'
        }
        // Le tableau ne tient pas compte de `size` : sans largeur explicite,
        // une consigne de plusieurs lignes repousse les colonnes suivantes
        // hors de l'écran.
        return (
          <span
            className="block max-w-[280px] truncate text-text-light"
            title={notice}
          >
            {notice}
          </span>
        )
      },
    }),
    columnHelper.display({
      id: 'role',
      header: 'Rôle',
      size: 160,
      cell: ({ row }) => {
        const role = row.original.role
        return role ? THEMATIC_ROLE[role] : '—'
      },
    }),
    columnHelper.display({
      id: 'internal',
      header: 'Interne',
      size: 100,
      cell: ({ row }) => (row.original.internal ? 'Oui' : '—'),
    }),
    columnHelper.display({
      id: 'soignants',
      header: 'Soignants',
      size: 300,
      cell: ({ row }) => <EtiquettesTronquees items={row.original.soignants} />,
    }),
    columnHelper.display({
      id: 'subThematics',
      header: 'Sous-thématiques',
      size: 300,
      cell: ({ row }) => (
        <EtiquettesTronquees
          items={subThematicsByThematic.get(row.original.id) ?? []}
        />
      ),
    }),
  ]

  if (!canManage) {
    return columns
  }

  return [
    ...columns,
    columnHelper.display({
      id: 'actions',
      header: '',
      size: 60,
      meta: { align: 'right' },
      cell: ({ row }) => {
        const thematic = row.original
        if (archived) {
          return (
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="icon"
                title="Restaurer"
                onClick={() => onRestore(thematic.id)}
              >
                <Undo2 className="w-3 h-3" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                title="Supprimer définitivement"
                onClick={() => onDeleteForever(thematic.id)}
              >
                <Trash2 className="w-3 h-3 text-destructive" />
              </Button>
            </div>
          )
        }
        return (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="icon"
              title="Modifier la thématique"
              onClick={() => onEdit(thematic)}
            >
              <Pencil className="w-4 h-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              title="Supprimer"
              onClick={() => onArchive(thematic.id)}
            >
              <Trash className="w-3 h-3 text-destructive" />
            </Button>
          </div>
        )
      },
    }),
  ]
}
