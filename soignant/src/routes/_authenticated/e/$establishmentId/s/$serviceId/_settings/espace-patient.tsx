import { createFileRoute, redirect } from '@tanstack/react-router'

import DashboardLayout from '@/components/dashboard.layout.tsx'
import { ReglagesEspacePatient } from '@/components/settings/reglagesEspacePatient.tsx'
import { can } from '@/hooks/useCan.ts'
import { usePatientPortalSettingsQuery } from '@/queries/usePatientPortal.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'

// Maquette 44b : l'application des patients du service, réglée en un seul écran avec un aperçu.
export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/_settings/espace-patient',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'patient-portal:manage')) {
      throw redirect({
        to: '/e/$establishmentId/s/$serviceId/agenda',
        params,
      })
    }
  },
  component: EspacePatientPage,
})

function EspacePatientPage() {
  const { data } = usePatientPortalSettingsQuery()
  return (
    <DashboardLayout>
      {data && <ReglagesEspacePatient initial={data} />}
    </DashboardLayout>
  )
}
