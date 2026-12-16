import Boom from '@hapi/boom'

import type { IocContainer } from '../types/application/ioc'
import type {
  CorrespondentDomainInterface,
  CorrespondentEntity,
  CorrespondentPatient,
  CorrespondentUpdate,
  CorrespondentWrite,
  PatientCorrespondentCreate,
  PatientCorrespondentEntity,
  PatientCorrespondentUpdate,
} from '../types/domain/correspondent.domain.interface'
import type { PatientServiceFileDomainInterface } from '../types/domain/patientServiceFile.domain.interface'
import type { CorrespondentRepositoryInterface } from '../types/infra/orm/repositories/correspondent.repository.interface'
import type { AppEventBus } from '../utils/app-event-bus'

// Carnet des correspondants du service, et leurs liens avec les dossiers.
class CorrespondentDomain implements CorrespondentDomainInterface {
  private readonly correspondentRepository: CorrespondentRepositoryInterface
  private readonly patientServiceFileDomain: PatientServiceFileDomainInterface
  private readonly appEventBus: AppEventBus

  constructor({
    correspondentRepository,
    patientServiceFileDomain,
    appEventBus,
  }: IocContainer) {
    this.correspondentRepository = correspondentRepository
    this.patientServiceFileDomain = patientServiceFileDomain
    this.appEventBus = appEventBus
  }

  findAll(archived = false): Promise<CorrespondentEntity[]> {
    return this.correspondentRepository.findAll(archived)
  }

  create(params: CorrespondentWrite): Promise<CorrespondentEntity> {
    return this.correspondentRepository.create(params)
  }

  private async existant(id: string): Promise<CorrespondentEntity> {
    const correspondent = await this.correspondentRepository.find(id)
    if (!correspondent) {
      throw Boom.notFound('Correspondant introuvable')
    }
    return correspondent
  }

  async update(
    id: string,
    { archived, ...params }: CorrespondentUpdate,
  ): Promise<CorrespondentEntity> {
    await this.existant(id)
    return this.correspondentRepository.update(id, {
      ...params,
      ...(archived === undefined
        ? {}
        : { archivedAt: archived ? new Date() : null }),
    })
  }

  async findPatients(id: string): Promise<CorrespondentPatient[]> {
    await this.existant(id)
    const liens = await this.correspondentRepository.findLinksOf(id)
    return liens.map(({ serviceFile, ...lien }) => ({
      ...lien,
      firstName: serviceFile.patient.firstName,
      lastName: serviceFile.patient.lastName,
    }))
  }

  findForPatient(patientId: string): Promise<PatientCorrespondentEntity[]> {
    return this.correspondentRepository.findForPatient(patientId)
  }

  async link(
    patientId: string,
    { correspondentId, role, isTreatingPhysician }: PatientCorrespondentCreate,
    userID: string,
  ): Promise<PatientCorrespondentEntity> {
    await this.patientServiceFileDomain.ensureExists(patientId)
    const correspondent = await this.existant(correspondentId)
    if (correspondent.archivedAt) {
      throw Boom.conflict('Ce correspondant est archivé')
    }
    const deja = (
      await this.correspondentRepository.findForPatient(patientId)
    ).find((l) => l.correspondentId === correspondentId)
    if (deja) {
      throw Boom.conflict('Ce correspondant est déjà lié au dossier')
    }
    // Un seul médecin traitant par dossier : le nouveau remplace l'ancien.
    if (isTreatingPhysician) {
      await this.correspondentRepository.clearTreatingPhysician(patientId)
    }
    const lien = await this.correspondentRepository.createLink({
      patientId,
      correspondentId,
      role: role ?? null,
      isTreatingPhysician: isTreatingPhysician ?? false,
    })
    this.appEventBus.emit('patient.updated', { userID, patientId })
    return lien
  }

  private async lienExistant(patientId: string, linkId: string) {
    const lien = await this.correspondentRepository.findLink(patientId, linkId)
    if (!lien) {
      throw Boom.notFound('Correspondant du dossier introuvable')
    }
    return lien
  }

  async updateLink(
    patientId: string,
    linkId: string,
    params: PatientCorrespondentUpdate,
    userID: string,
  ): Promise<PatientCorrespondentEntity> {
    await this.lienExistant(patientId, linkId)
    if (params.isTreatingPhysician) {
      await this.correspondentRepository.clearTreatingPhysician(patientId)
    }
    const lien = await this.correspondentRepository.updateLink(linkId, params)
    this.appEventBus.emit('patient.updated', { userID, patientId })
    return lien
  }

  async unlink(
    patientId: string,
    linkId: string,
    userID: string,
  ): Promise<void> {
    await this.lienExistant(patientId, linkId)
    await this.correspondentRepository.deleteLink(linkId)
    this.appEventBus.emit('patient.updated', { userID, patientId })
  }
}

export { CorrespondentDomain }
