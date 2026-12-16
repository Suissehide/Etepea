import { loadConfig } from './config'
import { AwilixIocContainer } from './ioc/awilix/awilix-ioc-container'
import '../utils/date'

import type { Config } from '../types/application/config'
import type { IocContainer } from '../types/application/ioc'

const startIocContainer = (config: Config): AwilixIocContainer => {
  return new AwilixIocContainer(config)
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000

// Purge périodique du journal d'activité, sous `runAsSystem` pour toute la table.
const scheduleActivityLogCleanup = (instances: IocContainer): void => {
  const { activityLogDomain, logger, tenantContext } = instances
  const run = (): void => {
    tenantContext
      .runAsSystem(() => activityLogDomain.cleanup())
      .then(({ deleted }) =>
        logger.info(`ActivityLog cleanup: ${deleted} entrées supprimées`),
      )
      .catch((err) => {
        // Seule la classe de l'erreur : un message Prisma peut porter des valeurs soumises.
        const errorClass =
          err instanceof Error ? err.constructor.name : typeof err
        logger.error(`ActivityLog cleanup failed [${errorClass}]`)
      })
  }
  const timer = setInterval(run, ONE_DAY_MS)
  timer.unref?.()
  run()
}

// Même mécanisme pour le journal des consultations, rétention indépendante.
const schedulePatientAccessLogCleanup = (instances: IocContainer): void => {
  const { patientAccessLogDomain, logger, tenantContext } = instances
  const run = (): void => {
    tenantContext
      .runAsSystem(async () => {
        return await patientAccessLogDomain.cleanup()
      })
      .then(({ deleted }) =>
        logger.info(`PatientAccessLog cleanup: ${deleted} entrées supprimées`),
      )
      .catch((err) => {
        // Seule la classe de l'erreur.
        const errorClass =
          err instanceof Error ? err.constructor.name : typeof err
        logger.error(`PatientAccessLog cleanup failed [${errorClass}]`)
      })
  }
  const timer = setInterval(run, ONE_DAY_MS)
  timer.unref?.()
  run()
}

const FIFTEEN_MIN_MS = 15 * 60 * 1000

// Planification des notifications (rappels, diagnostic, fin de parcours, echeances, purge) et des rappels patients — troisieme appel de runAsSystem de ce fichier.
const scheduleNotifications = (instances: IocContainer): void => {
  const {
    notificationScheduler,
    patientReminderDomain,
    logger,
    tenantContext,
  } = instances
  const run = (): void => {
    tenantContext
      .runAsSystem(async () => ({
        ...(await notificationScheduler.runOnce(new Date())),
        patients: await patientReminderDomain.runOnce(new Date()),
      }))
      .then(({ created, purged, patients }) =>
        logger.info(
          `Notifications: ${created} créées, ${purged} purgées ; rappels patients : ${patients.push} notifications, ${patients.email} e-mails`,
        ),
      )
      .catch((err) => {
        const errorClass =
          err instanceof Error ? err.constructor.name : typeof err
        logger.error(`Notifications schedule failed [${errorClass}]`)
      })
  }
  const timer = setInterval(run, FIFTEEN_MIN_MS)
  timer.unref?.()
  run()
}

const ONE_MINUTE_MS = 60 * 1000

// Envoi des e-mails de notification (immediat ou resume quotidien a 7h Paris) — quatrieme appel de runAsSystem de ce fichier.
const scheduleNotificationMails = (instances: IocContainer): void => {
  const { notificationMailer, logger, tenantContext } = instances
  const run = (): void => {
    tenantContext
      .runAsSystem(async () => {
        return await notificationMailer.runOnce(new Date())
      })
      .then(({ sent, digests, skipped }) => {
        if (sent + digests + skipped > 0) {
          logger.info(
            `Notification mails: ${sent} envoyés, ${digests} résumés, ${skipped} ignorés`,
          )
        }
      })
      .catch((err) => {
        const errorClass =
          err instanceof Error ? err.constructor.name : typeof err
        logger.error(`Notification mails schedule failed [${errorClass}]`)
      })
  }
  const timer = setInterval(run, ONE_MINUTE_MS)
  timer.unref?.()
  run()
}

const startApp = async (): Promise<IocContainer> => {
  const config = loadConfig()
  const iocContainer = startIocContainer(config)
  const { httpServer } = iocContainer.instances

  await httpServer.configure()
  await httpServer.start()

  scheduleActivityLogCleanup(iocContainer.instances)
  schedulePatientAccessLogCleanup(iocContainer.instances)
  scheduleNotifications(iocContainer.instances)
  scheduleNotificationMails(iocContainer.instances)

  return iocContainer.instances
}

export {
  scheduleActivityLogCleanup,
  scheduleNotificationMails,
  scheduleNotifications,
  schedulePatientAccessLogCleanup,
  startApp,
  startIocContainer,
}
