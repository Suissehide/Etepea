import { createColumnHelper } from '@tanstack/react-table'
import { Pencil, Trash, Trash2, Undo2 } from 'lucide-react'

import { Etiquette } from '../components/table/etiquette.tsx'
import type { Features } from '../components/table/features.ts'
import { Button } from '../components/ui/button.tsx'
import { LOCATION_KINDS } from '../constants/location.constant.ts'
import type { Location } from '../types/location.ts'

const columnHelper = createColumnHelper<Features, Location>()

type LocationActions = {
  onEdit: (location: Location) => void
  onArchive: (id: string) => void
  onRestore: (id: string) => void
  onDeleteForever: (id: string) => void
  // Les archivees se consultent dans la meme table : seules les actions
  // changent, une archivee ne se reedite pas.
  archived: boolean
  // L'écran reste consultable par lecture seule ; sans `locations:write`,
  // les actions d'écriture ne doivent pas apparaître (le menu n'est pas la
  // seule barrière, une URL se tape à la main).
  canManage: boolean
}

export const getLocationColumns = ({
  onArchive,
  onRestore,
  onDeleteForever,
  archived,
  canManage,
  onEdit,
}: LocationActions) => {
  const columns = [
    columnHelper.accessor('name', {
      header: 'Nom',
    }),
    columnHelper.accessor('kind', {
      header: 'Type',
      cell: ({ getValue }) => {
        const kind = getValue()
        return kind ? (
          <Etiquette ton={LOCATION_KINDS[kind].ton}>
            {LOCATION_KINDS[kind].court}
          </Etiquette>
        ) : null
      },
    }),
    columnHelper.accessor('capacity', {
      header: 'Capacité',
      cell: ({ getValue }) => {
        const capacity = getValue()
        return capacity ? (
          <span className="text-text-light">{capacity} places</span>
        ) : null
      },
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
        const location = row.original
        if (archived) {
          return (
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="icon"
                title="Restaurer"
                onClick={() => onRestore(location.id)}
              >
                <Undo2 className="w-3 h-3" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                title="Supprimer définitivement"
                onClick={() => onDeleteForever(location.id)}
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
              title="Modifier la salle"
              onClick={() => onEdit(location)}
            >
              <Pencil className="w-4 h-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              title="Supprimer"
              onClick={() => onArchive(location.id)}
            >
              <Trash className="w-3 h-3 text-destructive" />
            </Button>
          </div>
        )
      },
    }),
  ]
}
