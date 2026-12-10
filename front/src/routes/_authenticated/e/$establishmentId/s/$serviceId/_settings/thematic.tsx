import { createFileRoute, redirect } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { getThematicColumns } from '@/columns/thematic.column.tsx'
import AddThematicForm from '@/components/custom/popup/addThematicForm.tsx'
import { ConfirmDeleteForm } from '@/components/custom/popup/confirmDeleteForm.tsx'
import ThematicSheet from '@/components/custom/sheet/thematicSheet.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { SubThematicsSection } from '@/components/settings/subThematicsSection.tsx'
import { VueSupprimesToggle } from '@/components/settings/vueSupprimesToggle.tsx'
import ReactTable from '@/components/table/reactTable.tsx'
import { Input } from '@/components/ui/input.tsx'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs.tsx'
import { can, useCan } from '@/hooks/useCan.ts'
import { useSoignantQueries } from '@/queries/useSoignant.ts'
import { useSubThematicQueries } from '@/queries/useSubThematic.ts'
import {
  useThematicMutations,
  useThematicQueries,
} from '@/queries/useThematic.ts'
import type { Thematic } from '@/types/thematic.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'

export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/_settings/thematic',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'thematics:write')) {
      throw redirect({
        to: '/e/$establishmentId/s/$serviceId/agenda',
        params,
      })
    }
  },
  component: ThematicSettings,
})

function ThematicSettings() {
  // Le menu ne montre cette page qu'aux détenteurs de `thematics:write`,
  // mais l'URL se tape à la main : les actions d'écriture se gardent aussi
  // ici, indépendamment du menu.
  const canManage = useCan('thematics:write')
  const [showArchived, setShowArchived] = useState(false)
  const { thematics, isPending } = useThematicQueries(showArchived)
  const { soignants } = useSoignantQueries()
  const { subThematics } = useSubThematicQueries()
  const { archiveThematic, restoreThematic, deleteForeverThematic } =
    useThematicMutations()
  const [archiveTargetId, setArchiveTargetId] = useState<string | null>(null)
  const [purgeTargetId, setPurgeTargetId] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ thematic: Thematic; key: number }>()

  const [searchTerm, setSearchTerm] = useState('')

  const sortedThematics = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    return (thematics ?? [])
      .filter((x) => !term || x.name.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  }, [thematics, searchTerm])

  const soignantOptions = useMemo(
    () =>
      [...(soignants ?? [])]
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
        .map((s) => ({ value: s.id, label: s.name })),
    [soignants],
  )

  const subThematicsByThematic = useMemo(() => {
    const map = new Map<string, { id: string; name: string }[]>()
    for (const sub of subThematics ?? []) {
      for (const t of sub.thematics) {
        map.set(t.id, [...(map.get(t.id) ?? []), sub])
      }
    }
    return map
  }, [subThematics])

  const columns = useMemo(
    () =>
      getThematicColumns({
        onArchive: (id) => setArchiveTargetId(id),
        onEdit: (thematic) => setEditing({ thematic, key: Date.now() }),
        onRestore: (id) => restoreThematic.mutate(id),
        onDeleteForever: (id) => setPurgeTargetId(id),
        archived: showArchived,
        subThematicsByThematic,
        canManage,
      }),
    [subThematicsByThematic, canManage, showArchived, restoreThematic],
  )

  return (
    <DashboardLayout>
      <Tabs
        defaultValue="thematics"
        className="flex-1 min-h-0 bg-background rounded-lg flex flex-col w-full gap-4"
      >
        <TabsList>
          <TabsTrigger value="thematics">Thématiques</TabsTrigger>
          <TabsTrigger value="subThematics">Sous-thématiques</TabsTrigger>
        </TabsList>

        <TabsContent value="thematics">
          <div className="flex justify-end items-center gap-3">
            <Input
              iconLeft={<Search className="w-4 h-4" />}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onClear={() => setSearchTerm('')}
              placeholder="Nom de la thématique..."
              className="w-72"
            />
            <VueSupprimesToggle
              showDeleted={showArchived}
              onShowDeletedChange={setShowArchived}
              feminin
              label="Thématiques à afficher"
            />
            {canManage && !showArchived && (
              <AddThematicForm onShowExisting={setSearchTerm} />
            )}
          </div>
          <ReactTable<Thematic>
            data={sortedThematics}
            columns={columns}
            filterId="thematic"
            isLoading={isPending}
            virtualize={false}
            onRowClick={
              canManage && !showArchived
                ? (thematic) => setEditing({ thematic, key: Date.now() })
                : undefined
            }
          />
          {editing && (
            <ThematicSheet
              key={editing.key}
              thematic={editing.thematic}
              soignantOptions={soignantOptions}
            />
          )}
        </TabsContent>

        <TabsContent value="subThematics">
          <SubThematicsSection canManage={canManage} />
        </TabsContent>

        <ConfirmDeleteForm
          open={!!archiveTargetId}
          setOpen={(open) => {
            if (!open) {
              setArchiveTargetId(null)
            }
          }}
          onConfirm={() => {
            if (archiveTargetId) {
              archiveThematic.mutate(archiveTargetId)
            }
            setArchiveTargetId(null)
          }}
          loading={archiveThematic.isPending}
          title="Supprimer la thématique"
          description="Elle sort des listes de choix. Les rendez-vous et créneaux qui la portent la conservent, et elle se restaure depuis le filtre « Supprimées »."
        />

        <ConfirmDeleteForm
          open={!!purgeTargetId}
          setOpen={(open) => {
            if (!open) {
              setPurgeTargetId(null)
            }
          }}
          onConfirm={() => {
            if (purgeTargetId) {
              deleteForeverThematic.mutate(purgeTargetId)
            }
            setPurgeTargetId(null)
          }}
          loading={deleteForeverThematic.isPending}
          title="Supprimer définitivement"
          description="Cette thématique disparaîtra pour de bon. L'opération est refusée tant que la thématique est utilisée quelque part."
          confirmLabel="Supprimer définitivement"
          confirmLoadingLabel="Suppression..."
        />
      </Tabs>
    </DashboardLayout>
  )
}
