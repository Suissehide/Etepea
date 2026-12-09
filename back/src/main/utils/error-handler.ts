import { Boom, conflict, internal, notFound } from '@hapi/boom'

import { Prisma } from '../../generated/client'
import PrismaErrorCodes from '../infra/orm/error-codes-prisma'
import type { IocContainer } from '../types/application/ioc'
import type {
  ErrorHandlerInterface,
  InputErrorHandler,
} from '../types/utils/error-handler'
import type { Logger } from '../types/utils/logger'

class ErrorHandler implements ErrorHandlerInterface {
  private readonly logger: Logger

  constructor({ logger }: IocContainer) {
    this.logger = logger
  }

  boomErrorFromPrismaError({
    entityName,
    parentEntityName,
    error,
  }: InputErrorHandler): Boom<unknown> {
    // Jamais l'erreur brute dans un message ou un journal : une PrismaClientValidationError recopie le `data`
    // complet, champs cliniques compris. Seules la classe et l'entité sont journalisées.
    const errorClass =
      error instanceof Error ? error.constructor.name : typeof error
    let boomError: Boom<unknown> = internal(
      `Something went wrong while handling ${entityName} [${errorClass}]`,
    )
    if (error instanceof Boom) {
      boomError = error
    } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
      const { code } = error
      // Le code et l'entité seulement. `meta` n'est pas lu : sa forme a changé sous Prisma 7.8 et il pourrait porter des valeurs soumises.
      this.logger.debug(`Prisma error [${code}] on ${entityName}`)
      if (code === PrismaErrorCodes.OPERATION_DEPENDS_ON_MISSING_RECORD) {
        boomError = notFound(`${entityName} with this ID doesn't exist`)
      }
      if (code === PrismaErrorCodes.FOREIGN_KEY_CONSTRAINT_FAILED) {
        const field = parentEntityName ?? 'unknown relation'
        boomError = conflict(
          `${entityName} cannot be deleted because it has related records (${field})`,
        )
      }
      if (code === PrismaErrorCodes.OPERATION_FAILED_ON_UNIQUE_CONSTRAINT) {
        boomError = conflict(`${entityName} already exists (unknown field)`)
      }
    }
    return boomError
  }
}

export { ErrorHandler }
