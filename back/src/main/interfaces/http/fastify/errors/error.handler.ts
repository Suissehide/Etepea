import type { Boom } from '@hapi/boom'
import { html } from 'common-tags'
import type {
  FastifyError,
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from 'fastify'

import type {
  ErrorNormalizer,
  ErrorResponse,
} from '../../../../types/interfaces/http/fastify/errors'
import {
  TenantContextMissingError,
  TenantScopeMissingError,
} from '../../../../utils/tenant-errors'
import { pathWithoutQuery } from '../../../../utils/url-helper'
import {
  defaultErrorResponse,
  errorNormalizer,
} from './normalizers/error.normalizer'

const normalizeResponse = (
  error: unknown,
  customErrorNormalizers: ErrorNormalizer[],
): ErrorResponse => {
  const initialCustomError = error as Partial<ErrorResponse>
  const customError = [...customErrorNormalizers, errorNormalizer].reduce<
    Partial<ErrorResponse>
  >((acc, normalizer) => normalizer(acc) ?? acc, initialCustomError)
  return {
    ...defaultErrorResponse,
    ...customError,
  }
}

// Ne garde que les lignes `at ...` : la pile commence par le message, qui peut porter des valeurs soumises.
const stackFramesOnly = (error: unknown): string | undefined => {
  if (!(error instanceof Error) || !error.stack) {
    return undefined
  }
  const frames = error.stack.split('\n').filter((line) => /^\s*at\s/.test(line))
  return frames.length > 0 ? frames.join('\n') : undefined
}

const isBoomLike = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  (error as { isBoom?: boolean }).isBoom === true

// Messages écrits par nous, comme un Boom ; le garde-fou de tenant y nomme l'entrée à ajouter.
const isOwnErrorMessage = (error: unknown): boolean =>
  isBoomLike(error) ||
  error instanceof TenantScopeMissingError ||
  error instanceof TenantContextMissingError

// Classe, message seulement s'il vient de notre code, et pile filtrée : jamais une valeur soumise.
const diagnosticOf = (error: unknown): string => {
  const errorClass =
    error instanceof Error ? error.constructor.name : typeof error
  const parts = [`class=${errorClass}`]
  if (isOwnErrorMessage(error) && error instanceof Error) {
    parts.push(`message=${error.message}`)
  }
  const frames = stackFramesOnly(error)
  if (frames) {
    parts.push(`stack=${frames}`)
  }
  return parts.join(' | ')
}

// Chemin seul, sans chaine de requete : meme regle que le journal des requetes dans
// fastify-http-server.ts — les deux partagent `pathWithoutQuery`.
const routeOf = (request: FastifyRequest): string =>
  `${request.method} ${pathWithoutQuery(request.url)}`

const buildErrorHandler = (...errorNormalizers: ErrorNormalizer[]) => {
  return function (
    this: FastifyInstance,
    error: Boom | Error | FastifyError,
    request: FastifyRequest,
    reply: FastifyReply,
  ): string | { error: string; message: string; statusCode: number } {
    // Pas de `log.debug(error)` : second canal d'erreur brute, actif justement en enquête.
    this.log.error(
      `Error (#${request.id}) ${routeOf(request)}: ${diagnosticOf(error)}`,
    )
    const errorResponse = normalizeResponse(error, errorNormalizers)
    this.log.error(`Error: ${JSON.stringify(errorResponse)}`)
    reply.status(errorResponse.statusCode)
    const accept = request.accepts()
    if (accept.type('json', 'html') === 'html') {
      reply.type('text/html')
      return html`
        <html lang="en">
          <body>
            <h2>${errorResponse.error}</h2>
            <h3>${errorResponse.message}</h3>
          </body>
        </html>
      `
    }
    return {
      error: errorResponse.error,
      message: errorResponse.message,
      statusCode: errorResponse.statusCode,
    }
  }
}

// Exportée pour `scripts/bootstrap-super-admin.ts`.
export { buildErrorHandler, isOwnErrorMessage, normalizeResponse }
