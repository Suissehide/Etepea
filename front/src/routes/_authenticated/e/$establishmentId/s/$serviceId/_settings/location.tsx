import { createFileRoute, redirect } from '@tanstack/react-router'
import { Search, Tags } from 'lucide-react'
import { useMemo, useState } from 'react'

import { getLocationColumns } from '@/columns/location.column.tsx'
import AddLocationForm from '@/components/custom/popup/addLocationForm.tsx'
import { ConfirmDeleteForm } from '@/components/custom/popup/confirmDeleteForm.tsx'
import LocationKindsSheet from '@/components/custom/sheet/locationKindsSheet.tsx'
import LocationSheet from '@/components/custom/sheet/locationSheet.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { VueSupprimesToggle } from '@/components/settings/vueSupprimesToggle.tsx'
import ReactTable from '@/components/table/reactTable.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Page, PageEntete } from '@/components/ui/page.tsx'
import { can, useCan } from '@/hooks/useCan.ts'
import {
  useLocationKinds,
  useLocationMutations,
  useLocationQueries,
} from '@/queries/useLocation.ts'
import type { Location } from '@/types/location.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'

export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/_settings/location',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'locations:write')) {
      throw redirect({
        to: '/e/$establishmentId/s/$serviceId/agenda',
        params,
      })
    }
  },
  component: LocationSettings,
})

function LocationSettings() {
  // Le menu ne montre cette page qu'aux détenteurs de `locations:write` (le coordinateur),
  // mais l'URL se tape à la main : les actions d'écriture se gardent aussi
  // ici, indépendamment du menu.
  const canManage = useCan('locations:write')
  const [showArchived, setShowArchived] = useState(false)
  const { locations, isPending } = useLocationQueries(showArchived)
  const { archiveLocation, restoreLocation, deleteForeverLocation } =
    useLocationMutations()
  const [archiveTargetId, setArchiveTargetId] = useState<string | null>(null)
  const [purgeTargetId, setPurgeTargetId] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ location: Location; key: number }>()

  const [searchTerm, setSearchTerm] = useState('')
  const { kinds } = useLocationKinds()
  const [typesOuverts, setTypesOuverts] = useState(false)

  const sortedLocations = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    return (locations ?? []).filter(
      (x) => !term || x.name.toLowerCase().includes(term),
    )
  }, [locations, searchTerm])

  const columns = useMemo(
    () =>
      getLocationColumns({
        onArchive: (id) => setArchiveTargetId(id),
        onEdit: (location) => setEditing({ location, key: Date.now() }),
        onRestore: (id) => restoreLocation.mutate(id),
        onDeleteForever: (id) => setPurgeTargetId(id),
        archived: showArchived,
        canManage,
        kinds,
      }),
    [canManage, showArchived, restoreLocation, kinds],
  )

  return (
    <DashboardLayout>
      <Page>
        <PageEntete titre="Salles">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              iconLeft={<Search className="w-4 h-4" />}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onClear={() => setSearchTerm('')}
              placeholder="Nom de la salle..."
              className="w-72"
            />
            <VueSupprimesToggle
              showDeleted={showArchived}
              onShowDeletedChange={setShowArchived}
              feminin
              label="Salles à afficher"
            />
            {canManage && !showArchived && (
              <>
                <Button variant="outline" onClick={() => setTypesOuverts(true)}>
                  <Tags className="w-4 h-4" />
                  Types de salle
                </Button>
                <AddLocationForm onShowExisting={setSearchTerm} />
              </>
            )}
          </div>
        </PageEntete>

        <ReactTable<Location>
          data={sortedLocations}
          columns={columns}
          filterId="location"
          isLoading={isPending}
          onRowClick={
            canManage && !showArchived
              ? (location) => setEditing({ location, key: Date.now() })
              : undefined
          }
        />

        {typesOuverts && (
          <LocationKindsSheet onClose={() => setTypesOuverts(false)} />
        )}

        {editing && (
          <LocationSheet key={editing.key} location={editing.location} />
        )}

        <ConfirmDeleteForm
          open={!!archiveTargetId}
          setOpen={(open) => {
            if (!open) {
              setArchiveTargetId(null)
            }
          }}
          onConfirm={() => {
            if (archiveTargetId) {
              archiveLocation.mutate(archiveTargetId)
            }
            setArchiveTargetId(null)
          }}
          loading={archiveLocation.isPending}
          title="Supprimer la salle"
          description="Elle sort des listes de choix. Les créneaux qui la portent la conservent, et elle se restaure depuis le filtre « Supprimées »."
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
              deleteForeverLocation.mutate(purgeTargetId)
            }
            setPurgeTargetId(null)
          }}
          loading={deleteForeverLocation.isPending}
          title="Supprimer définitivement"
          description="Cette salle disparaîtra pour de bon. L'opération est refusée tant que la salle est utilisée quelque part."
          confirmLabel="Supprimer définitivement"
          confirmLoadingLabel="Suppression..."
        />
      </Page>
    </DashboardLayout>
  )
}
