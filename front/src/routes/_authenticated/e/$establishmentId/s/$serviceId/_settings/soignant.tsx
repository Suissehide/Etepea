import { createFileRoute, redirect } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { getSoignantColumns } from '@/columns/soignant.column.tsx'
import AddSoignantForm from '@/components/custom/popup/addSoignantForm.tsx'
import { ConfirmDeleteForm } from '@/components/custom/popup/confirmDeleteForm.tsx'
import SoignantSheet from '@/components/custom/sheet/soignantSheet.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { VueSupprimesToggle } from '@/components/settings/vueSupprimesToggle.tsx'
import ReactTable from '@/components/table/reactTable.tsx'
import { Input } from '@/components/ui/input.tsx'
import { can, useCan } from '@/hooks/useCan.ts'
import { useRolesQuery } from '@/queries/useRoles.ts'
import { useServiceMembersQuery } from '@/queries/useServiceMembers.ts'
import {
  useSoignantMutations,
  useSoignantQueries,
} from '@/queries/useSoignant.ts'
import { useThematicQueries } from '@/queries/useThematic.ts'
import type { Soignant } from '@/types/soignant.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'

// Soignants du SERVICE (2026-09-29) : un soignant est un metier qui intervient ici, pas une
// personne unique de l'etablissement. Le coordinateur (`soignants:write`) les gere, leurs
// thematiques, et les comptes qui les incarnent dans ce service.
export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/_settings/soignant',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'soignants:write')) {
      throw redirect({
        to: '/e/$establishmentId/s/$serviceId/agenda',
        params,
      })
    }
  },
  component: SoignantSettings,
})

function SoignantSettings() {
  // Le menu ne montre cette page qu'aux détenteurs de `soignants:write` (le coordinateur),
  // mais l'URL se tape à la main : les actions d'écriture se gardent aussi
  // ici, indépendamment du menu.
  const canManage = useCan('soignants:write')
  const canLinkAccounts = useCan('service-members:manage')
  const [showArchived, setShowArchived] = useState(false)
  const { allSoignants: soignants, isPending } =
    useSoignantQueries(showArchived)
  const { restoreSoignant, deleteForeverSoignant, updateSoignant } =
    useSoignantMutations()
  const [purgeTargetId, setPurgeTargetId] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ soignant: Soignant; key: number }>()
  const { thematics } = useThematicQueries()
  const { members } = useServiceMembersQuery()
  const { roles } = useRolesQuery()

  const [searchTerm, setSearchTerm] = useState('')

  const sortedSoignants = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    return (soignants ?? [])
      .filter((x) => !term || x.name.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  }, [soignants, searchTerm])

  const thematicOptions = useMemo(
    () =>
      [...(thematics ?? [])]
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
        .map((t) => ({ value: t.id, label: t.name })),
    [thematics],
  )

  const columns = useMemo(
    () =>
      getSoignantColumns({
        onRestore: (id) => restoreSoignant.mutate(id),
        onEdit: (soignant) => setEditing({ soignant, key: Date.now() }),
        onDeleteForever: (id) => setPurgeTargetId(id),
        onToggleActive: (id, inactive) =>
          updateSoignant.mutate({ id, inactive }),
        onToggleHidden: (id, hidden) => updateSoignant.mutate({ id, hidden }),
        archived: showArchived,
        thematics: thematics ?? [],
        members: members ?? [],
        canManage,
        roles,
        onChangeDefaultRole: (id, defaultRoleId) =>
          updateSoignant.mutate({ id, defaultRoleId }),
      }),
    [
      thematics,
      members,
      canManage,
      roles,
      showArchived,
      restoreSoignant,
      updateSoignant,
    ],
  )

  return (
    <DashboardLayout>
      <div className="flex-1 min-h-0 bg-background rounded-lg flex flex-col w-full gap-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h1 className="h-9 flex items-center text-text-dark text-xl font-semibold">
            Soignants
          </h1>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              iconLeft={<Search className="w-4 h-4" />}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onClear={() => setSearchTerm('')}
              placeholder="Nom du soignant..."
              className="w-72"
            />
            <VueSupprimesToggle
              showDeleted={showArchived}
              onShowDeletedChange={setShowArchived}
              label="Soignants à afficher"
            />
            {canManage && !showArchived && (
              <AddSoignantForm onShowExisting={setSearchTerm} />
            )}
          </div>
        </div>

        <ReactTable<Soignant>
          data={sortedSoignants}
          columns={columns}
          filterId="soignant"
          isLoading={isPending}
          virtualize={false}
          onRowClick={
            canManage && !showArchived
              ? (soignant) => setEditing({ soignant, key: Date.now() })
              : undefined
          }
        />

        {editing && (
          <SoignantSheet
            key={editing.key}
            soignant={editing.soignant}
            thematics={thematics ?? []}
            thematicOptions={thematicOptions}
            members={members ?? []}
            canLinkAccounts={canLinkAccounts}
          />
        )}

        <ConfirmDeleteForm
          open={!!purgeTargetId}
          setOpen={(open) => {
            if (!open) {
              setPurgeTargetId(null)
            }
          }}
          onConfirm={() => {
            if (purgeTargetId) {
              deleteForeverSoignant.mutate(purgeTargetId)
            }
            setPurgeTargetId(null)
          }}
          loading={deleteForeverSoignant.isPending}
          title="Supprimer définitivement"
          description="Ce soignant disparaîtra pour de bon. L'opération est refusée tant qu'il figure au planning, porte une tâche ou est incarné par un membre."
          confirmLabel="Supprimer définitivement"
          confirmLoadingLabel="Suppression..."
        />
      </div>
    </DashboardLayout>
  )
}
