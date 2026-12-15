import type { Config } from '../types/application/config'

type FrontConfig = Pick<Config, 'corsOrigin' | 'frontUrl'>

export const frontOrigins = (config: FrontConfig): string[] =>
  (config.corsOrigin ?? config.frontUrl)
    .split(',')
    .map((origin) => origin.trim())

// Les liens des e-mails pointent vers le domaine d'où part l'action, s'il est autorisé.
export const frontUrlFor = (
  config: FrontConfig,
  origin: string | undefined,
): string =>
  origin && frontOrigins(config).includes(origin) ? origin : config.frontUrl
