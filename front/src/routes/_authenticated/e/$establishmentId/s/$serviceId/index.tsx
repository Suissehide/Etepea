import { createFileRoute } from '@tanstack/react-router'

import { redirectToFirstTab } from '@/utils/tabGuard.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'

export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/',
)({
  beforeLoad: ({ context, params }) =>
    redirectToFirstTab(
      resolveTenantContext(context.authState.user, params),
      params,
    ),
})
