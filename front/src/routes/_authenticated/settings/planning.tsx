import { createFileRoute } from '@tanstack/react-router'

import { redirectToDefaultService } from '@/utils/legacyRedirect.ts'

export const Route = createFileRoute('/_authenticated/settings/planning')({
  beforeLoad: ({ context }) =>
    redirectToDefaultService(
      context.authState.user,
      '/e/$establishmentId/s/$serviceId/planning',
    ),
})
