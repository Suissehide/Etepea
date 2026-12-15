import { AsyncLocalStorage } from 'node:async_hooks'

import type {
  ServiceTenant,
  Tenant,
  TenantContextInterface,
  TenantStore,
} from '../types/utils/tenant-context'
import { TenantContextMissingError } from './tenant-errors'

// `enter` est appelé par le hook du plugin tenant, `run` par les tests et traitements encadrés,
// `runAsSystem` par les tâches hors requête. `enterWith` ne referme pas sa portée : `clear()` est
// appelé en tête de chaque requête pour ne pas hériter du tenant de la précédente.
const geler = (tenant: Tenant): Tenant => {
  if (tenant.servicePermissions !== null) {
    Object.freeze(tenant.servicePermissions)
  }
  Object.freeze(tenant.soignantIds)
  return Object.freeze(tenant)
}

class TenantContext implements TenantContextInterface {
  private readonly storage = new AsyncLocalStorage<TenantStore | undefined>()
  private readonly origin = new AsyncLocalStorage<string | undefined>()

  // Store et tenant gelés en profondeur (`servicePermissions` et `soignantIds` compris) : muter l'objet rendu par
  // `peek()` repointerait tout le contexte. `request.tenant` est le même objet. tenant-context.test.ts
  // vérifie que le gel est total.
  enter(tenant: Tenant): void {
    this.storage.enterWith(
      Object.freeze({ kind: 'tenant', tenant: geler(tenant) }),
    )
  }

  clear(): void {
    this.storage.enterWith(undefined)
  }

  // Même gel, et pour la même raison, que `enter` ci-dessus : l'enveloppe ET le tenant.
  run<T>(tenant: Tenant, fn: () => Promise<T>): Promise<T> {
    return this.storage.run(
      Object.freeze({ kind: 'tenant', tenant: geler(tenant) }),
      fn,
    )
  }

  // Origine (en-tête Origin) de la requête en cours, pour les liens des e-mails.
  enterOrigin(origin: string | undefined): void {
    this.origin.enterWith(origin)
  }

  requestOrigin(): string | undefined {
    return this.origin.getStore()
  }

  peek(): TenantStore | undefined {
    return this.storage.getStore()
  }

  current(): Tenant {
    const store = this.storage.getStore()
    if (store?.kind !== 'tenant') {
      throw new TenantContextMissingError('no tenant in the current request')
    }
    return store.tenant
  }

  currentService(): ServiceTenant {
    const tenant = this.current()
    if (tenant.serviceId === null || tenant.servicePermissions === null) {
      throw new TenantContextMissingError('no service in the current tenant')
    }
    return {
      ...tenant,
      serviceId: tenant.serviceId,
      servicePermissions: tenant.servicePermissions,
    }
  }

  scope(): { serviceId: string; establishmentId: string } {
    const { serviceId, establishmentId } = this.currentService()
    return { serviceId, establishmentId }
  }

  establishmentScope(): { establishmentId: string } {
    return { establishmentId: this.current().establishmentId }
  }

  runAsSystem<T>(fn: () => Promise<T>): Promise<T> {
    return this.storage.run(Object.freeze({ kind: 'system' }), fn)
  }

  // Contexte superadmin : liste déclarée de couples (modèle, opération), voir SUPERADMIN_OPERATIONS.
  // La lecture du contexte doit survenir avant la première suspension : une requête Prisma est
  // paresseuse, et `run` ne tient la portée que jusqu'au retour du rappel. Un rappel synchrone nu qui
  // rend la promesse Prisma perd donc le contexte ; un rappel `async` qui lit après un `await` aussi.
  // `await` à l'intérieur reste la convention (et `suspicious/useAwait` l'exige).
  runAsSuperAdmin<T>(fn: () => Promise<T>): Promise<T> {
    return this.storage.run(Object.freeze({ kind: 'superadmin' }), fn)
  }
}

export { TenantContext }
