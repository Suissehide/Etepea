import Boom from '@hapi/boom'

import type { IocContainer } from '../types/application/ioc'
import type {
  CourrierDomainInterface,
  LetterTemplateEntity,
  LetterTemplateUpdate,
  LetterTemplateWrite,
  PatientDocumentCreate,
  PatientDocumentEntity,
} from '../types/domain/courrier.domain.interface'
import type { PatientServiceFileDomainInterface } from '../types/domain/patientServiceFile.domain.interface'
import type { CourrierRepositoryInterface } from '../types/infra/orm/repositories/courrier.repository.interface'
import type { UserRepositoryInterface } from '../types/infra/orm/repositories/user.repository.interface'
import type { AppEventBus } from '../utils/app-event-bus'
import { COURRIERS_PAR_DEFAUT } from '../utils/courriers-par-defaut'

class CourrierDomain implements CourrierDomainInterface {
  private readonly courrierRepository: CourrierRepositoryInterface
  private readonly patientServiceFileDomain: PatientServiceFileDomainInterface
  private readonly userRepository: UserRepositoryInterface
  private readonly appEventBus: AppEventBus

  constructor({
    courrierRepository,
    patientServiceFileDomain,
    userRepository,
    appEventBus,
  }: IocContainer) {
    this.courrierRepository = courrierRepository
    this.patientServiceFileDomain = patientServiceFileDomain
    this.userRepository = userRepository
    this.appEventBus = appEventBus
  }

  // Les modèles livrés naissent à la première lecture d'un service qui n'en a jamais eu.
  async findTemplates(archived = false): Promise<LetterTemplateEntity[]> {
    if ((await this.courrierRepository.countTemplates()) === 0) {
      await this.courrierRepository.createTemplates(
        COURRIERS_PAR_DEFAUT.map((c, displayOrder) => ({ ...c, displayOrder })),
      )
    }
    return this.courrierRepository.findTemplates(archived)
  }

  async createTemplate(
    params: LetterTemplateWrite,
  ): Promise<LetterTemplateEntity> {
    const displayOrder = await this.courrierRepository.countTemplates()
    return this.courrierRepository.createTemplate({ ...params, displayOrder })
  }

  async updateTemplate(
    id: string,
    { archived, ...params }: LetterTemplateUpdate,
  ): Promise<LetterTemplateEntity> {
    if (!(await this.courrierRepository.findTemplate(id))) {
      throw Boom.notFound('Courrier type introuvable')
    }
    return this.courrierRepository.updateTemplate(id, {
      ...params,
      ...(archived === undefined
        ? {}
        : { archivedAt: archived ? new Date() : null }),
    })
  }

  findDocuments(patientId: string): Promise<PatientDocumentEntity[]> {
    return this.courrierRepository.findDocuments(patientId)
  }

  async createDocument(
    patientId: string,
    params: PatientDocumentCreate,
    userID: string,
  ): Promise<PatientDocumentEntity> {
    await this.patientServiceFileDomain.ensureExists(patientId)
    const user = await this.userRepository.findIdentity(userID)
    const authorName =
      [user.firstName, user.lastName].filter(Boolean).join(' ') || null
    const document = await this.courrierRepository.createDocument({
      ...params,
      patientId,
      authorName,
    })
    // Journalisé sous le dossier, comme une écriture du sous-dossier.
    this.appEventBus.emit('patient.updated', { userID, patientId })
    return document
  }
}

export { CourrierDomain }
