import Boom from '@hapi/boom'

import type { Config } from '../types/application/config'
import type { IocContainer } from '../types/application/ioc'
import type {
  PatientAccessLogDomainInterface,
  RecordAccessInput,
} from '../types/domain/patientAccessLog.domain.interface'
import type {
  PatientAccessLogPage,
  PatientAccessLogPageParams,
  PatientAccessLogRepositoryInterface,
  PlatformAccessLogFilters,
} from '../types/infra/orm/repositories/patientAccessLog.repository.interface'
import type { TenantContextInterface } from '../types/utils/tenant-context'
import { CLINICAL_FIELDS } from '../utils/clinical-fields'

const CLINICAL_FIELD_SET: ReadonlySet<string> = new Set(CLINICAL_FIELDS)

class PatientAccessLogDomain implements PatientAccessLogDomainInterface {
  private readonly patientAccessLogRepository: PatientAccessLogRepositoryInterface
  private readonly tenantContext: TenantContextInterface
  private readonly config: Config

  constructor({
    patientAccessLogRepository,
    tenantContext,
    config,
  }: IocContainer) {
    this.patientAccessLogRepository = patientAccessLogRepository
    this.tenantContext = tenantContext
    this.config = config
  }

  // `exportFilters` est le seul champ libre de la table : refusé avant tout appel au dépôt s'il porte
  // une clé clinique. Testé avec un vrai contexte de tenant.
  async record(input: RecordAccessInput): Promise<void> {
    this.assertNoClinicalContent(input.exportFilters)
    // Un accès par octroi doit se distinguer d'un accès de soin. Sans `origine` (contexte construit hors
    // résolution, dans les tests), c'est un accès réel, jamais l'inverse.
    const { origine } = this.tenantContext.current()
    await this.patientAccessLogRepository.create({
      ...input,
      accesParOctroi: origine === 'octroi',
    })
  }

  // Relais : le cloisonnement se joue dans le dépôt.
  findByPatientInService(
    patientId: string,
    params: PatientAccessLogPageParams,
  ): Promise<PatientAccessLogPage> {
    return this.patientAccessLogRepository.findByPatientInService(
      patientId,
      params,
    )
  }

  findByPatientInEstablishment(
    patientId: string,
    params: PatientAccessLogPageParams,
  ): Promise<PatientAccessLogPage> {
    return this.patientAccessLogRepository.findByPatientInEstablishment(
      patientId,
      params,
    )
  }

  findAllPlatformWide(
    filters: PlatformAccessLogFilters,
  ): Promise<PatientAccessLogPage> {
    return this.patientAccessLogRepository.findAllPlatformWide(filters)
  }

  // Rétention paramétrable, calcul dupliqué à dessein avec `ActivityLogDomain.cleanup`.
  async cleanup(): Promise<{ deleted: number }> {
    const cutoff = new Date()
    cutoff.setMonth(cutoff.getMonth() - this.config.logRetentionMonths)
    const deleted =
      await this.patientAccessLogRepository.deleteOlderThan(cutoff)
    return { deleted }
  }

  // Seule barrière contre du contenu clinique dans ce journal : cherche à toute profondeur, et refuse
  // une chaîne qui n'est pas du JSON au lieu de l'accepter.
  private assertNoClinicalContent(exportFilters: string | undefined): void {
    if (exportFilters === undefined) {
      return
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(exportFilters)
    } catch {
      throw Boom.badRequest(
        "Le journal des consultations refuse un exportFilters non analysable (JSON invalide) : impossible de garantir l'absence de contenu clinique",
      )
    }
    const key = this.findClinicalKey(parsed)
    if (key !== null) {
      throw Boom.badRequest(
        `Le journal des consultations ne peut jamais porter de contenu clinique (cle "${key}")`,
      )
    }
  }

  // Scindée en trois méthodes pour la complexité cognitive.
  private findClinicalKey(value: unknown): string | null {
    if (Array.isArray(value)) {
      return this.findClinicalKeyInList(value)
    }
    if (typeof value === 'object' && value !== null) {
      return this.findClinicalKeyInObject(value as Record<string, unknown>)
    }
    return null
  }

  private findClinicalKeyInList(items: unknown[]): string | null {
    for (const item of items) {
      const found = this.findClinicalKey(item)
      if (found !== null) {
        return found
      }
    }
    return null
  }

  private findClinicalKeyInObject(obj: Record<string, unknown>): string | null {
    for (const [key, nested] of Object.entries(obj)) {
      if (CLINICAL_FIELD_SET.has(key)) {
        return key
      }
      const found = this.findClinicalKey(nested)
      if (found !== null) {
        return found
      }
    }
    return null
  }
}

export { PatientAccessLogDomain }
