import { createFileRoute } from '@tanstack/react-router'

import { redirectToDefaultService } from '@/utils/legacyRedirect.ts'

export const Route = createFileRoute('/_authenticated/dashboard')({
  beforeLoad: ({ context }) =>
    redirectToDefaultService(
      context.authState.user,
      '/e/$establishmentId/s/$serviceId/dashboard',
    ),
})
