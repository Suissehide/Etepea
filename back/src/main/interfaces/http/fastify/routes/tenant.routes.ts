import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'

import {
  EXEMPTED_ADMIN_PATIENT_ROUTES,
  patientIdParamOf,
} from '../../../../utils/access-log-routes'
import {
  assertNoDeadPatientAccessEntry,
  assertPatientReadLogged,
  assertRoutePermission,
  isReadRoute,
} from '../plugins/tenant.plugin'
import { serviceActivityLogRouter } from './activityLog'
import { activityReportRouter } from './activityReport'
import { activitySettingsRouter } from './activitySettings'
import { appointmentRouter } from './appointment'
import { bilanRouter } from './bilan'
import { competenceRouter } from './competence'
import {
  correspondentRouter,
  patientCorrespondentRouter,
} from './correspondent'
import { letterTemplateRouter, patientDocumentRouter } from './courrier'
import { diagnosticEducatifRouter } from './diagnosticEducatif'
import { diagnosticEducatifTemplateRouter } from './diagnosticEducatifTemplate'
import { enrollmentIssueRouter } from './enrollmentIssue'
import { forbiddenWeekRouter } from './forbiddenWeek'
import { indicatorCatalogRouter, indicatorSetRouter } from './indicatorSet'
import { legacyAppointmentRouter } from './legacyAppointment'
import { locationReadRouter, locationWriteRouter } from './location'
import { notificationRouter } from './notification'
import { pathwayRouter } from './pathway'
import { pathwayTemplateRouter } from './pathwayTemplate'
import { patientRouter } from './patient'
import { patientAccessLogRouter } from './patientAccessLog'
import {
  patientPortalRouter,
  patientPortalSettingsRouter,
} from './patientPortal'
import { patientServiceFileRouter } from './patientServiceFile'
import { pdfAssetReadRouter, pdfAssetWriteRouter } from './pdfAsset'
import { pdfDesignReadRouter, pdfDesignWriteRouter } from './pdfDesign'
import { planningCycleRouter } from './planningCycle'
import { planningRestoreRouter } from './planningRestore'
import { serviceFieldRouter } from './serviceField'
import { serviceFieldCategoryRouter } from './serviceFieldCategory'
import { serviceInfoRouter } from './serviceInfo'
import { serviceMembersRouter } from './serviceMembers'
import { serviceRoleRouter } from './serviceRole'
import { slotRouter } from './slot'
import { slotTemplateRouter } from './slotTemplate'
import { soignantReadRouter, soignantWriteRouter } from './soignant'
import { subThematicRouter } from './subThematic'
import { taskRouter } from './task'
import { thematicRouter } from './thematic'

// Partagé avec l'enregistrement du plugin pour qu'ils ne divergent pas.
export const TENANT_PREFIX = '/e/:establishmentId/s/:serviceId'

// Garde-fou racine : une lecture de dossier enregistrée hors de `tenantRoutes` échapperait au journal.
// Refus sec, sauf les routes de `EXEMPTED_ADMIN_PATIENT_ROUTES` qui ne lisent jamais le dossier
// (URL exacte ; renommer un paramètre n'est pas une exemption). Limite : une route posée ailleurs
// avec ce préfixe littéral passerait sans hériter du crochet.
export const assertPatientRouteUnderTenant = (route: {
  method: unknown
  url: string
}): void => {
  if (!isReadRoute(route.method) || patientIdParamOf(route.url) === null) {
    return
  }
  if (route.url.startsWith(`${TENANT_PREFIX}/`)) {
    return
  }
  if (route.url in EXEMPTED_ADMIN_PATIENT_ROUTES) {
    return
  }
  throw new Error(
    `Route de lecture designant un dossier patient hors du greffon de tenant : GET ${route.url}. ` +
      `Le journal des consultations n'est pose que sous ${TENANT_PREFIX} : enregistrer cette ` +
      'route sous ce prefixe, ou la declarer dans EXEMPTED_ADMIN_PATIENT_ROUTES si elle ne lit ' +
      'jamais le dossier lui-meme (voir src/main/utils/access-log-routes.ts), sans quoi elle ne ' +
      'laissera aucune trace.',
  )
}

// Une exemption qui ne correspond plus à aucune route réelle bloque le démarrage.
export const assertNoDeadAdminPatientExemption = (
  seenRoutes: readonly { method: unknown; url: string }[],
): void => {
  const readable = new Set(
    seenRoutes.filter((route) => isReadRoute(route.method)).map((r) => r.url),
  )
  const dead = Object.keys(EXEMPTED_ADMIN_PATIENT_ROUTES).filter(
    (url) => !readable.has(url),
  )
  if (dead.length > 0) {
    throw new Error(
      `Entrees mortes dans EXEMPTED_ADMIN_PATIENT_ROUTES : ${dead
        .map((url) => `GET ${url}`)
        .join(
          ', ',
        )}. Aucune route GET reelle ne porte cette URL ; retirer l'entree ou corriger ` +
        "l'URL dans src/main/utils/access-log-routes.ts.",
    )
  }
}

// Toute route ici doit déclarer `config.permission`, sinon le démarrage échoue.
const tenantRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.addHook('onRoute', assertRoutePermission)
  // Toute lecture de dossier posée ici est journalisée ou exemptée, sinon le démarrage échoue.
  fastify.addHook('onRoute', assertPatientReadLogged)
  // Sens inverse, en `onReady` sur les routes réellement enregistrées. Tableau recréé à chaque
  // enregistrement : les tests montent plusieurs applications.
  const seenTenantRoutes: { method: unknown; url: string }[] = []
  fastify.addHook('onRoute', (route) => {
    seenTenantRoutes.push({ method: route.method, url: route.url })
  })
  fastify.addHook('onReady', () => {
    assertNoDeadPatientAccessEntry(seenTenantRoutes)
    return Promise.resolve()
  })
  fastify.addHook('onRequest', fastify.resolveTenant)
  fastify.addHook('preHandler', fastify.enforcePermission)
  // Sans `clinical:write`, on ne peut pas écraser ce qu'on ne peut pas lire.
  fastify.addHook('preValidation', fastify.stripClinicalInput)
  // Retire les champs cliniques des réponses quand l'appelant n'a pas
  // `clinical:read` (secrétariat, lecture seule). Voir tenant.plugin.ts.
  fastify.addHook('preSerialization', fastify.stripClinicalFields)
  fastify.addHook('onResponse', fastify.recordPatientAccess)

  await fastify.register(appointmentRouter, { prefix: '/appointment' })
  await fastify.register(legacyAppointmentRouter, {
    prefix: '/legacy-appointments',
  })
  await fastify.register(slotRouter, { prefix: '/slot' })
  await fastify.register(slotTemplateRouter, { prefix: '/slot-template' })
  await fastify.register(pathwayRouter, { prefix: '/pathway' })
  await fastify.register(pathwayTemplateRouter, { prefix: '/pathway-template' })
  await fastify.register(soignantReadRouter, { prefix: '/soignant' })
  await fastify.register(soignantWriteRouter, { prefix: '/soignant' })
  await fastify.register(thematicRouter, { prefix: '/thematic' })
  await fastify.register(subThematicRouter, { prefix: '/sub-thematics' })
  await fastify.register(serviceFieldRouter, { prefix: '/service-fields' })
  await fastify.register(serviceFieldCategoryRouter, {
    prefix: '/service-field-categories',
  })
  await fastify.register(locationReadRouter, { prefix: '/location' })
  await fastify.register(locationWriteRouter, { prefix: '/location' })
  await fastify.register(patientRouter, { prefix: '/patient' })
  await fastify.register(patientServiceFileRouter, {
    prefix: '/patient/:patientID/service-file',
  })
  await fastify.register(diagnosticEducatifTemplateRouter, {
    prefix: '/diagnostic-template',
  })
  await fastify.register(competenceRouter, { prefix: '/competence' })
  await fastify.register(letterTemplateRouter, { prefix: '/letter-template' })
  await fastify.register(patientDocumentRouter, {
    prefix: '/patient/:patientID/letter',
  })
  await fastify.register(correspondentRouter, { prefix: '/correspondent' })
  await fastify.register(patientCorrespondentRouter, {
    prefix: '/patient/:patientID/correspondent',
  })
  await fastify.register(bilanRouter, { prefix: '/patient/:patientID/bilan' })
  await fastify.register(diagnosticEducatifRouter, {
    prefix: '/patient/:patientId/diagnostic',
  })
  await fastify.register(enrollmentIssueRouter, {
    prefix: '/patient/:patientID/enrollment-issue',
  })
  await fastify.register(patientAccessLogRouter, {
    prefix: '/patient/:patientID/acces',
  })
  await fastify.register(forbiddenWeekRouter, { prefix: '/forbidden-week' })
  await fastify.register(planningCycleRouter, { prefix: '/planning-cycle' })
  await fastify.register(planningRestoreRouter, { prefix: '/planning/restore' })
  await fastify.register(serviceMembersRouter, { prefix: '/membres' })
  await fastify.register(serviceRoleRouter, { prefix: '/roles' })
  await fastify.register(serviceActivityLogRouter, { prefix: '/activity-log' })
  await fastify.register(activityReportRouter, { prefix: '/activite' })
  await fastify.register(indicatorSetRouter, { prefix: '/indicator-sets' })
  await fastify.register(pdfDesignReadRouter, { prefix: '/pdf-designs' })
  await fastify.register(pdfDesignWriteRouter, { prefix: '/pdf-designs' })
  await fastify.register(pdfAssetReadRouter, { prefix: '/pdf-assets' })
  await fastify.register(pdfAssetWriteRouter, { prefix: '/pdf-assets' })
  await fastify.register(indicatorCatalogRouter, {
    prefix: '/indicator-catalog',
  })
  await fastify.register(activitySettingsRouter, {
    prefix: '/activity-settings',
  })
  await fastify.register(serviceInfoRouter, { prefix: '/service-info' })
  await fastify.register(taskRouter, { prefix: '/taches' })
  await fastify.register(patientPortalRouter, { prefix: '/patient-portal' })
  await fastify.register(patientPortalSettingsRouter, {
    prefix: '/patient-portal-settings',
  })
  await fastify.register(notificationRouter, { prefix: '/notifications' })
}

export { tenantRoutes }
