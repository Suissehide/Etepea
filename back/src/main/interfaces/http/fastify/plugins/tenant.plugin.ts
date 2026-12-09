import Boom from '@hapi/boom'
import type {
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
  HookHandlerDoneFunction,
  onRequestHookHandler,
  onResponseAsyncHookHandler,
  preHandlerAsyncHookHandler,
  preSerializationAsyncHookHandler,
  preValidationAsyncHookHandler,
} from 'fastify'
import type { FastifyPluginAsync } from 'fastify/types/plugin'
import fastifyPlugin from 'fastify-plugin'

import {
  effectiveMemberships,
  liveGrantsForUser,
} from '../../../../domain/accessGrant.domain'
import type { LiveGrant } from '../../../../types/domain/accessGrant.domain.interface'
import type { AccessAction } from '../../../../types/domain/patientAccessLog.domain.interface'
import type { UserWithMemberships } from '../../../../types/infra/orm/repositories/user.repository.interface'
import type { Tenant } from '../../../../types/utils/tenant-context'
import {
  EXEMPTED_PATIENT_ROUTES,
  LOGGED_PATIENT_ROUTES,
  PATIENT_EXPORT_ROUTE_URL,
  type PatientExportQuery,
  patientIdParamOf,
  plannedPatientAccess,
  plannedPatientExportAccess,
} from '../../../../utils/access-log-routes'
import { withoutClinicalFields } from '../../../../utils/clinical-fields'
import { hasPermission, type Permission } from '../../../../utils/permissions'

declare module 'fastify' {
  export interface FastifyRequest {
    // Optionnel : absent sur le chemin d'échec de `resolveTenant`, où les hooks suivants tournent quand même.
    tenant?: Tenant
    // Posé par le handler de `GET /patient/export`, seul à connaître le nombre de dossiers rendus.
    patientExportCount?: number
  }
  export interface FastifyContextConfig {
    // Un tableau autorise quiconque détient l'une des permissions.
    permission?: Permission | readonly Permission[]
  }
  export interface FastifyInstance {
    // Style callback : un `enterWith` après un `await` en mode promesse perd le contexte (voir `resolve`).
    resolveTenant: onRequestHookHandler
    resolveEstablishmentAdmin: onRequestHookHandler
    enforcePermission: preHandlerAsyncHookHandler
    stripClinicalFields: preSerializationAsyncHookHandler
    stripClinicalInput: preValidationAsyncHookHandler
    // En `onResponse` : le statut est connu et l'écriture n'allonge pas la lecture du dossier.
    recordPatientAccess: onResponseAsyncHookHandler
  }
}

type TenantParams = { establishmentId: string; serviceId?: string }

// Tenant résolu depuis les appartenances effectives (réelles + octrois vivants, `effectiveMemberships`).
// 404 dans tous les cas d'échec pour ne pas révéler l'existence d'un établissement ou d'un service.
// `grants` sans défaut à dessein : chaque appelant doit dire explicitement « aucun octroi ».
export const resolveTenantFromUser = (
  user: UserWithMemberships,
  params: TenantParams,
  options: { requireEstablishmentAdmin: boolean },
  grants: LiveGrant[],
  now: Date = new Date(),
): Tenant => {
  const effectives = effectiveMemberships(user, grants, now)
  const membership = effectives.find(
    (m) => m.establishmentId === params.establishmentId,
  )
  if (!membership) {
    throw Boom.notFound()
  }
  // Le soignant lié n'existe que pour une appartenance réelle, porté par l'affectation de service.
  const soignantDuService = (serviceId: string): string | null =>
    membership.origine === 'reelle'
      ? (user.establishmentMemberships
          .find((m) => m.establishmentId === params.establishmentId)
          ?.serviceMemberships.find((sm) => sm.serviceId === serviceId)
          ?.soignantId ?? null)
      : null
  if (options.requireEstablishmentAdmin) {
    if (membership.role !== 'ADMIN') {
      throw Boom.notFound()
    }
    return {
      userId: user.id,
      establishmentId: membership.establishmentId,
      establishmentRole: membership.role,
      serviceId: null,
      servicePermissions: null,
      soignantId: null,
      // Le journal des consultations doit distinguer un accès par octroi d'un accès réel.
      origine: membership.origine,
    }
  }
  const service = membership.services.find((s) => s.id === params.serviceId)
  if (!service) {
    throw Boom.notFound()
  }
  return {
    userId: user.id,
    establishmentId: membership.establishmentId,
    establishmentRole: membership.role,
    serviceId: service.id,
    servicePermissions: service.permissions,
    soignantId: soignantDuService(service.id),
    origine: membership.origine,
  }
}

// « Voir en tant que » : l'en-tête porte un rôle du service, dont les permissions bornent
// celles du compte ; on ne fait que retirer des droits, jamais en ajouter.
export const VOIR_EN_TANT_QUE = 'x-voir-en-tant-que'

export const restreindreAuRole = (
  tenant: Tenant,
  rolePermissions: readonly string[],
): Tenant => ({
  ...tenant,
  establishmentRole: 'MEMBER',
  servicePermissions:
    tenant.servicePermissions?.filter((p) => rolePermissions.includes(p)) ??
    null,
})

const paramsOf = (request: FastifyRequest): TenantParams =>
  request.params as TenantParams

// Fail-safe : une route tenant ou admin sans `config.permission` fait échouer
// le démarrage. Utilisé par les hooks onRoute des plugins de routes.
export const assertRoutePermission = (route: {
  method: unknown
  url: string
  config?: { permission?: Permission | readonly Permission[] }
}): void => {
  if (!route.config?.permission) {
    throw new Error(
      `Route without permission: ${String(route.method)} ${route.url}`,
    )
  }
}

// Posé à la racine : une route dont l'URL porte un établissement mais enregistrée hors des plugins
// de tenant échapperait à tous leurs hooks.
export const assertTenantShapedRoute = (route: {
  method: unknown
  url: string
  config?: { permission?: Permission | readonly Permission[] }
}): void => {
  if (route.url.includes(':establishmentId')) {
    assertRoutePermission(route)
  }
}

// Chaîne pour `fastify.get`, tableau pour `fastify.route({ method: [...] })`.
export const isReadRoute = (method: unknown): boolean =>
  (Array.isArray(method) ? method.map(String) : [String(method)]).includes(
    'GET',
  )

// Toute lecture (GET) qui désigne un dossier patient doit être journalisée, sinon le serveur refuse
// de démarrer. Le paramètre patient n'a pas un nom uniforme : `patientIdParamOf` le reconnaît.
// Le hors-plugin est couvert par `assertPatientRouteUnderTenant` (routes/tenant.routes.ts).
export const assertPatientReadLogged = (route: {
  method: unknown
  url: string
}): void => {
  if (!isReadRoute(route.method)) {
    return
  }
  if (patientIdParamOf(route.url) === null) {
    return
  }
  if (
    route.url in LOGGED_PATIENT_ROUTES ||
    route.url in EXEMPTED_PATIENT_ROUTES
  ) {
    return
  }
  throw new Error(
    `Route de lecture patient hors du journal des consultations : GET ${route.url}. ` +
      'Inscrire cette route dans LOGGED_PATIENT_ROUTES (avec son action) ou dans ' +
      'EXEMPTED_PATIENT_ROUTES (avec sa raison), src/main/utils/access-log-routes.ts.',
  )
}

// Sens inverse : une entrée qui ne correspond plus à aucune route ferait croire à une couverture.
export const assertNoDeadPatientAccessEntry = (
  seenRoutes: readonly { method: unknown; url: string }[],
): void => {
  const readable = new Set(
    seenRoutes.filter((route) => isReadRoute(route.method)).map((r) => r.url),
  )
  const dead = [
    ...Object.keys(LOGGED_PATIENT_ROUTES).map((url) => ({
      url,
      list: 'LOGGED_PATIENT_ROUTES',
    })),
    ...Object.keys(EXEMPTED_PATIENT_ROUTES).map((url) => ({
      url,
      list: 'EXEMPTED_PATIENT_ROUTES',
    })),
  ].filter((entry) => !readable.has(entry.url))
  if (dead.length > 0) {
    throw new Error(
      `Entrees mortes dans le journal des consultations : ${dead
        .map((entry) => `${entry.list} -> GET ${entry.url}`)
        .join(
          ', ',
        )}. Aucune route GET reelle ne porte cette URL ; retirer l'entree ou corriger ` +
        "l'URL dans src/main/utils/access-log-routes.ts.",
    )
  }
}

// Le type ne sait pas que `enforcePermission` a déjà exigé le tenant : 404 plutôt qu'une assertion.
export const requireTenant = (request: FastifyRequest): Tenant => {
  if (!request.tenant) {
    throw Boom.notFound()
  }
  return request.tenant
}

// Ce qu'il faut journaliser pour cette requête : un dossier, l'export, ou `null`.
const resolvePlannedAccess = (
  request: FastifyRequest,
): {
  action: AccessAction
  patientId?: string
  exportCount?: number
  exportFilters?: string
} | null => {
  const url = request.routeOptions.url
  const dossier = plannedPatientAccess(
    url,
    request.params as Record<string, string | undefined>,
  )
  if (dossier !== null) {
    return dossier
  }
  return plannedPatientExportAccess(
    url,
    request.query as PatientExportQuery | undefined,
    request.patientExportCount,
  )
}

const tenantPlugin: FastifyPluginAsync = fastifyPlugin(
  (fastify: FastifyInstance) => {
    const {
      tenantContext,
      accessGrantRepository,
      patientAccessLogDomain,
      serviceRoleRepository,
    } = fastify.iocContainer

    // Mode callback obligatoire : en mode promesse, le contexte posé par `enterWith` après la lecture
    // asynchrone des octrois ne survit pas jusqu'au handler (tenant-plugin-concurrency.test.ts).
    // `done()` n'est appelé qu'après `enter()`, dans le `.then()`.
    const resolve = (options: {
      requireEstablishmentAdmin: boolean
    }): onRequestHookHandler =>
      function (
        this: FastifyInstance,
        request: FastifyRequest,
        _reply: FastifyReply,
        done: HookHandlerDoneFunction,
      ) {
        liveGrantsForUser(request.currentUser.id, accessGrantRepository)
          .then((grants) => {
            // Horloge lue à chaque requête : un octroi expiré est refusé dès la requête suivante.
            const tenant = resolveTenantFromUser(
              request.currentUser,
              paramsOf(request),
              options,
              grants,
              new Date(),
            )
            const roleId = request.headers[VOIR_EN_TANT_QUE]
            if (typeof roleId !== 'string') {
              return tenant
            }
            if (tenant.serviceId === null) {
              throw Boom.notFound()
            }
            // Le vrai tenant le temps de lire le rôle, remplacé ensuite par le tenant restreint.
            tenantContext.enter(tenant)
            return serviceRoleRepository
              .findByID(roleId)
              .then((role) => restreindreAuRole(tenant, role.permissions))
          })
          .then((tenant) => {
            request.tenant = tenant
            tenantContext.enter(tenant)
            done()
          })
          .catch(done)
      }

    fastify.decorate(
      'resolveTenant',
      resolve({ requireEstablishmentAdmin: false }),
    )
    fastify.decorate(
      'resolveEstablishmentAdmin',
      resolve({ requireEstablishmentAdmin: true }),
    )

    // Lit la permission déclarée dans `config` de la route ; le fail-safe
    // onRoute des plugins de routes garantit qu'elle existe.
    fastify.decorate(
      'enforcePermission',
      function (this: FastifyInstance, request: FastifyRequest) {
        const permission = request.routeOptions.config.permission
        if (!permission) {
          throw Boom.internal('Route without permission')
        }
        // Même 404 que `resolveTenantFromUser` : ne pas distinguer « inconnu » de « non autorisé ».
        if (!request.tenant) {
          throw Boom.notFound()
        }
        const { servicePermissions, establishmentRole } = request.tenant
        if (
          ![permission]
            .flat()
            .some((p) =>
              hasPermission({ servicePermissions, establishmentRole }, p),
            )
        ) {
          throw Boom.forbidden('Insufficient permission')
        }
        return Promise.resolve()
      },
    )
    // Filtre de sortie des champs cliniques, en hook pour couvrir toute route qui renverrait un patient.
    fastify.decorate(
      'stripClinicalFields',
      function (
        this: FastifyInstance,
        request: FastifyRequest,
        _reply: unknown,
        payload: unknown,
      ) {
        // Aussi exécuté sur une réponse d'erreur, sans tenant : on filtre, sans lever.
        if (!request.tenant) {
          return Promise.resolve(withoutClinicalFields(payload))
        }
        const { servicePermissions, establishmentRole } = request.tenant
        if (
          hasPermission(
            { servicePermissions, establishmentRole },
            'clinical:read',
          )
        ) {
          return Promise.resolve(payload)
        }
        return Promise.resolve(withoutClinicalFields(payload))
      },
    )
    // Pendant en entrée : un rôle qui ne lit pas le clinique ne doit pas pouvoir l'écraser. Retirer la clé
    // avant validation laisse la colonne inchangée.
    fastify.decorate(
      'stripClinicalInput',
      function (this: FastifyInstance, request: FastifyRequest) {
        // Même parti pris que le filtre de sortie : sans tenant, on retire.
        if (!request.tenant) {
          request.body = withoutClinicalFields(request.body)
          return Promise.resolve()
        }
        const { servicePermissions, establishmentRole } = request.tenant
        if (
          !hasPermission(
            { servicePermissions, establishmentRole },
            'clinical:write',
          )
        ) {
          request.body = withoutClinicalFields(request.body)
        }
        return Promise.resolve()
      },
    )
    // Journal des consultations, en crochet pour couvrir toute nouvelle route de lecture.
    // `record` lit le contexte de tenant : on vérifie que `peek()` rend le même objet que
    // `request.tenant`, sinon une ligne serait attribuée au mauvais établissement. En cas de doute,
    // rien n'est écrit et l'incident est journalisé.
    fastify.decorate(
      'recordPatientAccess',
      (request: FastifyRequest, reply: FastifyReply) => {
        // 1. Une réponse en erreur n'est pas une consultation.
        if (reply.statusCode >= 400) {
          return Promise.resolve()
        }
        // 1 bis. Un HEAD ne rend aucun corps (aucune route HEAD aujourd'hui, mais sans dépendre de ce réglage).
        if (request.method !== 'GET') {
          return Promise.resolve()
        }
        // 1 ter. Export sans compteur posé par le handler : bug d'assemblage, signalé.
        if (
          request.routeOptions.url === PATIENT_EXPORT_ROUTE_URL &&
          request.patientExportCount === undefined
        ) {
          request.log.error(
            'PatientAccessLog: export sans nombre de dossiers connu, action non journalisee',
          )
          return Promise.resolve()
        }
        // 2. Seules les routes déclarées journalisées, ou l'export.
        const prevu = resolvePlannedAccess(request)
        if (prevu === null) {
          return Promise.resolve()
        }
        const { action, patientId, exportCount, exportFilters } = prevu
        // 3. Refuse à la fois le tenant absent et le contexte d'une autre requête, sans lever mais en le disant.
        const store = tenantContext.peek()
        if (store?.kind !== 'tenant' || store.tenant !== request.tenant) {
          // `request.log` pour garder le `reqId`.
          request.log.error(
            `PatientAccessLog: contexte de tenant absent ou etranger a la requete, ${action} non journalise`,
          )
          return Promise.resolve()
        }
        return patientAccessLogDomain
          .record({
            patientId,
            // Valeur issue du contexte qui vient d'être vérifié.
            userID: store.tenant.userId,
            userFirstName: request.currentUser?.firstName ?? null,
            userLastName: request.currentUser?.lastName ?? null,
            action,
            exportCount,
            exportFilters,
          })
          .catch((err: unknown) => {
            // Un journal en panne ne doit pas empêcher de soigner, ni disparaître en silence. Seule la classe de
            // l'erreur est journalisée : le message Prisma recopie le `data` (patient, agent).
            const errorClass =
              err instanceof Error ? err.constructor.name : typeof err
            request.log.error(
              `PatientAccessLog: echec de journalisation de ${action} [${errorClass}]`,
            )
          })
      },
    )
    return Promise.resolve()
  },
)

export { tenantPlugin }
