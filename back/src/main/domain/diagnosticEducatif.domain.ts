import type { IocContainer } from '../types/application/ioc'
import type {
  DiagnosticEducatifCreateEntity,
  DiagnosticEducatifDomainInterface,
  DiagnosticEducatifEntity,
  DiagnosticEducatifUpdateEntity,
} from '../types/domain/diagnosticEducatif.domain.interface'
import type { PatientServiceFileDomainInterface } from '../types/domain/patientServiceFile.domain.interface'
import type { DiagnosticEducatifRepositoryInterface } from '../types/infra/orm/repositories/diagnosticEducatif.repository.interface'
import type { DiagnosticEducatifTemplateRepositoryInterface } from '../types/infra/orm/repositories/diagnosticEducatifTemplate.repository.interface'
import type { AppEventBus } from '../utils/app-event-bus'
import type {
  DiagnosticAnswers,
  DiagnosticSection,
} from '../utils/diagnostic-modele'

// Seules les questions encore actives du modele se modifient ; une reponse a une question
// retiree reste en lecture seule.
export const reponsesModifiables = (
  sections: DiagnosticSection[],
  answers: DiagnosticAnswers,
): DiagnosticAnswers => {
  const actives = new Set(
    sections
      .filter((s) => !s.archivedAt)
      .flatMap((s) => s.questions)
      .filter((q) => !q.archivedAt)
      .map((q) => q.id),
  )
  return Object.fromEntries(
    Object.entries(answers).filter(([id]) => actives.has(id)),
  )
}

class DiagnosticEducatifDomain implements DiagnosticEducatifDomainInterface {
  private readonly diagnosticEducatifRepository: DiagnosticEducatifRepositoryInterface
  private readonly diagnosticEducatifTemplateRepository: DiagnosticEducatifTemplateRepositoryInterface
  private readonly patientServiceFileDomain: PatientServiceFileDomainInterface
  private readonly appEventBus: AppEventBus

  constructor({
    diagnosticEducatifRepository,
    diagnosticEducatifTemplateRepository,
    patientServiceFileDomain,
    appEventBus,
  }: IocContainer) {
    this.diagnosticEducatifRepository = diagnosticEducatifRepository
    this.diagnosticEducatifTemplateRepository =
      diagnosticEducatifTemplateRepository
    this.patientServiceFileDomain = patientServiceFileDomain
    this.appEventBus = appEventBus
  }

  findByPatientID(patientId: string): Promise<DiagnosticEducatifEntity[]> {
    return this.diagnosticEducatifRepository.findByPatientID(patientId)
  }

  findByID(id: string): Promise<DiagnosticEducatifEntity> {
    return this.diagnosticEducatifRepository.findByID(id)
  }

  async create(
    params: DiagnosticEducatifCreateEntity,
    userID: string,
  ): Promise<DiagnosticEducatifEntity> {
    // `templateId` n'a pas de clé composite en base : le repository filtré
    // répond 404 si le modèle appartient à un autre service.
    const template = await this.diagnosticEducatifTemplateRepository.findByID(
      params.templateId,
    )

    // Le diagnostic pose une clé étrangère (patientId, serviceId) → PatientServiceFile :
    // garantir que le sous-dossier existe avant l'écriture, comme pour l'inscription en
    // parcours (voir PatientDomain.processEnrollments).
    await this.patientServiceFileDomain.ensureExists(params.patientId)
    const diag = await this.diagnosticEducatifRepository.create({
      ...params,
      answers: reponsesModifiables(template.sections, params.answers ?? {}),
    })
    this.appEventBus.emit('diagnostic.created', {
      userID,
      diagnosticId: diag.id,
    })
    return diag
  }

  async update(
    id: string,
    params: DiagnosticEducatifUpdateEntity,
    userID: string,
  ): Promise<DiagnosticEducatifEntity> {
    let answers: DiagnosticAnswers | undefined
    if (params.answers) {
      const current = await this.diagnosticEducatifRepository.findByID(id)
      const template = await this.diagnosticEducatifTemplateRepository.findByID(
        current.templateId,
      )
      answers = {
        ...current.answers,
        ...reponsesModifiables(template.sections, params.answers),
      }
    }
    const diag = await this.diagnosticEducatifRepository.update(id, {
      title: params.title,
      answers,
    })
    this.appEventBus.emit('diagnostic.updated', {
      userID,
      diagnosticId: diag.id,
    })
    return diag
  }

  delete(id: string): Promise<DiagnosticEducatifEntity> {
    return this.diagnosticEducatifRepository.delete(id)
  }
}

export { DiagnosticEducatifDomain }
