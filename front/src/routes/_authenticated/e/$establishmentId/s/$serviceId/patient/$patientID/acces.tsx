import {
  createFileRoute,
  Link,
  redirect,
  useParams,
} from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'

import { getAccessLogColumns } from '@/columns/accessLog.column.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { ReactTable } from '@/components/table/reactTable.tsx'
import { Button } from '@/components/ui/button.tsx'
import { EtatVide } from '@/components/ui/etatVide.tsx'
import { Page, PageTitre } from '@/components/ui/page.tsx'
import { SqueletteTableau } from '@/components/ui/skeleton.tsx'
import { can } from '@/hooks/useCan.ts'
import { queryState } from '@/libs/queryState.ts'
import { usePatientAccessLogQuery } from '@/queries/useAccessLog.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import type { PatientAccessLogEntry } from '@/types/accessLog.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'

// Le journal des accès à UN
// dossier patient, à l'échelle du service courant (`GET /e/:establishmentId/s/:serviceId/patient/
// :patientID/acces`). Réservé à `consultations:read` (rôle COORDINATEUR
// uniquement, `utils/permissions.ts`) : même garde, même redirection que `activity-log.tsx`
// (vers le tableau de bord, pas `/choose-context` — le contexte lui-même reste valide, seule la
// permission manque).
export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/patient/$patientID/acces',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'consultations:read')) {
      throw redirect({
        to: '/e/$establishmentId/s/$serviceId/agenda',
        params,
      })
    }
  },
  component: PatientAccessLogPage,
})

// Pagination côté serveur (2026-10-01) : cette lecture n'avait AUCUNE borne — un dossier très
// consulté rendait tout son journal d'une traite, et ce journal gagne une ligne à chaque ouverture
// du dossier. Même taille de première page que les deux autres journaux du dépôt.
const PREMIERE_PAGE = { pageIndex: 0, pageSize: 25 }

function PatientAccessLogPage() {
  const { establishmentId, serviceId, patientID } = useParams({
    from: '/_authenticated/e/$establishmentId/s/$serviceId/patient/$patientID/acces',
  })
  const [pagination, setPagination] = useState(PREMIERE_PAGE)
  const { data, isPending, error } = usePatientAccessLogQuery(patientID, {
    page: pagination.pageIndex + 1,
    pageSize: pagination.pageSize,
  })

  // Résout `serviceId` en nom lisible pour la colonne « Service » (`columns/accessLog.column.tsx`) :
  // la liste des services de CET établissement vient déjà de la session (`GET /me`), aucune
  // requête supplémentaire n'est nécessaire pour ce seul affichage.
  const user = useAuthStore((state) => state.user)
  const services =
    user?.establishments.find(
      (establishment) => establishment.id === establishmentId,
    )?.services ?? []

  const etat = queryState({ isPending, error, hasData: data !== undefined })

  const columns = getAccessLogColumns({ services })

  return (
    <DashboardLayout>
      <Page>
        <div className="flex items-center gap-3">
          <Button
            asChild
            variant="outline"
            size="icon"
            title="Retour au dossier"
          >
            <Link
              to="/e/$establishmentId/s/$serviceId/patient/$patientID"
              params={{ establishmentId, serviceId, patientID }}
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </Button>
          <PageTitre>Consultations du dossier</PageTitre>
        </div>

        {etat === 'pending' && <SqueletteTableau />}

        {(etat === 'error' || etat === 'empty') && (
          <EtatVide variante="zone">
            Impossible de charger le journal des accès. Réessayez plus tard.
          </EtatVide>
        )}

        {etat === 'ready' && data && (
          <ReactTable<PatientAccessLogEntry>
            data={data.data}
            columns={columns}
            serverPagination={{
              ...pagination,
              rowCount: data.total,
              onChange: setPagination,
            }}
            filterId="patient-access-log"
            emptyState={
              <EtatVide>Aucun accès enregistré pour ce dossier.</EtatVide>
            }
          />
        )}
      </Page>
    </DashboardLayout>
  )
}
