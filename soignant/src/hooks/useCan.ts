import { useAuthStore, type VoirEnTantQue } from '../store/useAuthStore.ts'
import type { TenantContext, User } from '../types/auth.ts'
import {
  DEFAULT_ROLE_NAMES,
  hasPermission,
  type Permission,
} from '../utils/permissions.ts'

// Même borne que le back (`restreindreAuRole`) : on ne fait que retirer des droits.
export const appliquerVoirEnTantQue = (
  context: TenantContext,
  simule: VoirEnTantQue | null,
): TenantContext =>
  simule?.establishmentId === context.establishmentId &&
  simule.serviceId === context.serviceId
    ? {
        ...context,
        establishmentRole: 'MEMBER',
        servicePermissions:
          context.servicePermissions?.filter((p) =>
            simule.permissions.includes(p),
          ) ?? null,
      }
    : context

const permet = (
  context: TenantContext | null,
  simule: VoirEnTantQue | null,
  permission: Permission | readonly Permission[],
): boolean => {
  if (context === null) {
    return false
  }
  const effectif = appliquerVoirEnTantQue(context, simule)
  // Une liste vaut « l'une quelconque ».
  return (Array.isArray(permission) ? permission : [permission]).some((p) =>
    hasPermission(
      {
        servicePermissions: effectif.servicePermissions,
        establishmentRole: effectif.establishmentRole,
      },
      p,
    ),
  )
}

export const can = (
  context: TenantContext | null,
  permission: Permission | readonly Permission[],
): boolean => permet(context, useAuthStore.getState().voirEnTantQue, permission)

export const useCan = (
  permission: Permission | readonly Permission[],
): boolean => {
  const context = useAuthStore((state) => state.context)
  const simule = useAuthStore((state) => state.voirEnTantQue)
  return permet(context, simule, permission)
}

// Page temporaire « RDV de l'ancienne app » : rôle Coordinateur seulement (l'administrateur l'est
// implicitement), rôle simulé compris. Même règle que le back (`legacyAppointment.ts`).
export const estCoordinateur = (
  user: User | null,
  context: TenantContext | null,
): boolean => {
  const simule = useAuthStore.getState().voirEnTantQue
  if (
    simule?.establishmentId === context?.establishmentId &&
    simule?.serviceId === context?.serviceId
  ) {
    return simule?.roleName === DEFAULT_ROLE_NAMES.COORDINATEUR
  }
  const service = user?.establishments
    .find((e) => e.id === context?.establishmentId)
    ?.services.find((s) => s.id === context?.serviceId)
  return (
    service?.roleId === null ||
    service?.roleName === DEFAULT_ROLE_NAMES.COORDINATEUR
  )
}
