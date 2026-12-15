import Boom from '@hapi/boom'

import type { IocContainer } from '../../../types/application/ioc'
import type {
  PatientAccountEntity,
  PatientAppointmentRow,
  PatientDocumentFile,
  PatientDocumentSummary,
  PatientParcoursRow,
  PatientPortalLogEntity,
  PatientServiceBranding,
  PatientSpaceRepositoryInterface,
} from '../../../types/infra/orm/repositories/patientSpace.repository.interface'
import type {
  Tenant,
  TenantContextInterface,
} from '../../../types/utils/tenant-context'
import type { PostgresPrismaClient } from '../postgres-client'

const DOCUMENT_SUMMARY = {
  id: true,
  serviceId: true,
  title: true,
  fileName: true,
  mimeType: true,
  sharedAt: true,
  readAt: true,
} as const

const BRANDING = {
  id: true,
  name: true,
  portalPhone: true,
  portalHours: true,
  portalAbsenceDelayHours: true,
} as const

// Jamais `transmissionNotes`, `rejectionReason` ni les autres participants : le patient ne voit que lui.
const APPOINTMENT_SELECT = {
  id: true,
  serviceId: true,
  absenceAnnouncedAt: true,
  appointment: {
    select: {
      startDate: true,
      endDate: true,
      type: true,
      slot: {
        select: {
          isIndividual: true,
          location: { select: { name: true } },
          thematic: { select: { name: true, internal: true } },
        },
      },
    },
  },
} as const

type AppointmentSelected = {
  id: string
  serviceId: string
  absenceAnnouncedAt: Date | null
  appointment: {
    startDate: Date
    endDate: Date
    type: string | null
    slot: {
      isIndividual: boolean
      location: { name: string } | null
      thematic: { name: string; internal: boolean } | null
    }
  }
}

const toRow = (row: AppointmentSelected): PatientAppointmentRow => ({
  id: row.id,
  serviceId: row.serviceId,
  startDate: row.appointment.startDate,
  endDate: row.appointment.endDate,
  type: row.appointment.type,
  title: row.appointment.slot.thematic?.name ?? 'Séance',
  location: row.appointment.slot.location?.name ?? null,
  isIndividual: row.appointment.slot.isIndividual,
  absenceAnnouncedAt: row.absenceAnnouncedAt,
})

class PatientSpaceRepository implements PatientSpaceRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.tenantContext = tenantContext
  }

  private get scope() {
    return this.tenantContext.scope()
  }

  // ---- Côté soignant ----

  findAccountOfPatient(
    patientId: string,
  ): Promise<PatientAccountEntity | null> {
    const { establishmentId } = this.tenantContext.establishmentScope()
    return this.prisma.patientAccount.findFirst({
      where: { patientId, establishmentId },
    })
  }

  // Le patient doit être suivi par le service courant, pas seulement connu de l'établissement.
  async patientInService(
    patientId: string,
  ): Promise<{ email: string | null } | null> {
    const scope = this.scope
    const suivi = await this.prisma.patientServiceFile.count({
      where: { ...scope, patientId },
    })
    if (suivi === 0) {
      return null
    }
    return this.prisma.patient.findUnique({
      where: {
        id_establishmentId: {
          id: patientId,
          establishmentId: scope.establishmentId,
        },
      },
      select: { email: true },
    })
  }

  upsertInvitation(input: {
    patientId: string
    email: string
    createdBy: string
    linkTokenHash: string
    linkExpiresAt: Date
  }): Promise<PatientAccountEntity> {
    const { establishmentId } = this.scope
    const lien = {
      email: input.email,
      linkTokenHash: input.linkTokenHash,
      linkExpiresAt: input.linkExpiresAt,
      codeHash: null,
      codeExpiresAt: null,
      codeAttempts: 0,
    }
    return this.prisma.patientAccount.upsert({
      where: { patientId: input.patientId },
      create: {
        ...lien,
        establishmentId,
        patientId: input.patientId,
        createdBy: input.createdBy,
      },
      // Réinviter rouvre un accès révoqué ; le compte garde son journal.
      update: { ...lien, revokedAt: null },
    })
  }

  async revoke(accountId: string): Promise<void> {
    const { establishmentId } = this.scope
    await this.prisma.patientAccount.updateMany({
      where: { id: accountId, establishmentId },
      data: {
        revokedAt: new Date(),
        tokenVersion: { increment: 1 },
        linkTokenHash: null,
        linkExpiresAt: null,
        codeHash: null,
        codeExpiresAt: null,
      },
    })
  }

  logsOf(accountId: string, take: number): Promise<PatientPortalLogEntity[]> {
    return this.prisma.patientPortalLog.findMany({
      where: { accountId },
      select: { id: true, action: true, detail: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take,
    })
  }

  documentsOfPatient(patientId: string): Promise<PatientDocumentSummary[]> {
    return this.prisma.patientDocument.findMany({
      where: { ...this.scope, patientId },
      select: DOCUMENT_SUMMARY,
      orderBy: { sharedAt: 'desc' },
    })
  }

  createDocument(input: {
    patientId: string
    title: string
    fileName: string
    mimeType: string
    bytes: Uint8Array
    sharedBy: string
  }): Promise<PatientDocumentSummary> {
    return this.prisma.patientDocument.create({
      data: {
        ...this.scope,
        ...input,
        bytes: Buffer.from(input.bytes),
      },
      select: DOCUMENT_SUMMARY,
    })
  }

  async deleteDocument(
    patientId: string,
    documentId: string,
  ): Promise<boolean> {
    const { count } = await this.prisma.patientDocument.deleteMany({
      where: { ...this.scope, patientId, id: documentId },
    })
    return count > 0
  }

  serviceSettings(): Promise<PatientServiceBranding> {
    const { serviceId, establishmentId } = this.scope
    return this.prisma.service.findUniqueOrThrow({
      where: { id_establishmentId: { id: serviceId, establishmentId } },
      select: BRANDING,
    })
  }

  updateServiceSettings(input: {
    portalPhone: string | null
    portalHours: string | null
    portalAbsenceDelayHours: number
  }): Promise<PatientServiceBranding> {
    const { serviceId, establishmentId } = this.scope
    return this.prisma.service.update({
      where: { id_establishmentId: { id: serviceId, establishmentId } },
      data: input,
      select: BRANDING,
    })
  }

  // ---- Côté patient, sans contexte ----

  findAccountById(id: string): Promise<PatientAccountEntity | null> {
    return this.prisma.patientAccount.findUnique({ where: { id } })
  }

  findAccountByLinkHash(hash: string): Promise<PatientAccountEntity | null> {
    return this.prisma.patientAccount.findUnique({
      where: { linkTokenHash: hash },
    })
  }

  findActiveAccountsByEmail(email: string): Promise<PatientAccountEntity[]> {
    return this.prisma.patientAccount.findMany({
      where: { email: email.toLowerCase(), revokedAt: null },
    })
  }

  updateAccount(
    id: string,
    data: Parameters<PatientSpaceRepositoryInterface['updateAccount']>[1],
  ): Promise<PatientAccountEntity> {
    const { bumpTokenVersion, ...rest } = data
    return this.prisma.patientAccount.update({
      where: { id },
      data: {
        ...rest,
        ...(bumpTokenVersion ? { tokenVersion: { increment: 1 } } : {}),
      },
    })
  }

  async log(accountId: string, action: string, detail?: string): Promise<void> {
    await this.prisma.patientPortalLog.create({
      data: { accountId, action, detail: detail ?? null },
    })
  }

  async establishmentName(establishmentId: string): Promise<string> {
    const establishment = await this.prisma.establishment.findUniqueOrThrow({
      where: { id: establishmentId },
      select: { name: true },
    })
    return establishment.name
  }

  // Traversée assumée : « quels services actifs suivent ce patient » porte par nature sur
  // plusieurs services. Bornée à l'établissement et au patient du compte ; ne rend que des ids.
  async servicesOfPatient(
    establishmentId: string,
    patientId: string,
  ): Promise<string[]> {
    const rows = await this.tenantContext.runAsSystem(async () => {
      return await this.prisma.patientServiceFile.findMany({
        where: {
          establishmentId,
          patientId,
          service: { deactivatedAt: null },
        },
        select: { serviceId: true },
        orderBy: { createdAt: 'asc' },
      })
    })
    return rows.map((row) => row.serviceId)
  }

  // ---- Côté patient, sous le tenant d'un service ----

  async patientIdentity(
    patientId: string,
  ): Promise<{ firstName: string; lastName: string }> {
    const { establishmentId } = this.tenantContext.establishmentScope()
    const patient = await this.prisma.patient.findUnique({
      where: { id_establishmentId: { id: patientId, establishmentId } },
      select: { firstName: true, lastName: true },
    })
    if (!patient) {
      throw Boom.unauthorized('Unknown patient')
    }
    return patient
  }

  serviceBranding(serviceId: string): Promise<PatientServiceBranding> {
    const { establishmentId } = this.tenantContext.establishmentScope()
    return this.prisma.service.findUniqueOrThrow({
      where: { id_establishmentId: { id: serviceId, establishmentId } },
      select: BRANDING,
    })
  }

  // Présence pointée seulement ; ni notes ni niveaux de compétence.
  async parcoursOf(
    patientId: string,
  ): Promise<{ seances: PatientParcoursRow[]; education: unknown }> {
    const { serviceId } = this.scope
    const [rows, file] = await Promise.all([
      this.prisma.appointmentPatient.findMany({
        where: {
          ...this.scope,
          patientId,
          appointment: { slot: { archivedAt: null } },
        },
        select: {
          status: true,
          appointment: {
            select: {
              startDate: true,
              slot: {
                select: {
                  thematic: { select: { name: true, internal: true } },
                },
              },
            },
          },
        },
        orderBy: { appointment: { startDate: 'asc' } },
      }),
      this.prisma.patientServiceFile.findUnique({
        where: { patientId_serviceId: { patientId, serviceId } },
        select: { education: true },
      }),
    ])
    return {
      seances: rows
        .filter((r) => !r.appointment.slot.thematic?.internal)
        .map((r) => ({
          title: r.appointment.slot.thematic?.name ?? 'Séance',
          startDate: r.appointment.startDate,
          present: r.status === null ? null : r.status === 'yes',
        })),
      education: file?.education ?? {},
    }
  }

  async appointmentsOf(
    patientId: string,
    from: Date,
  ): Promise<PatientAppointmentRow[]> {
    const rows = await this.prisma.appointmentPatient.findMany({
      where: {
        ...this.scope,
        patientId,
        appointment: {
          startDate: { gte: from },
          slot: { archivedAt: null },
        },
      },
      select: APPOINTMENT_SELECT,
      orderBy: { appointment: { startDate: 'asc' } },
    })
    return rows
      .filter((row) => !row.appointment.slot.thematic?.internal)
      .map(toRow)
  }

  // Marque l'absence et crée la tâche du secrétariat, ensemble ou pas du tout.
  async announceAbsence(input: {
    patientId: string
    appointmentPatientId: string
    note: string | null
  }): Promise<PatientAppointmentRow | null> {
    const scope = this.scope
    const where = {
      ...scope,
      id: input.appointmentPatientId,
      patientId: input.patientId,
    }
    const current = await this.prisma.appointmentPatient.findFirst({
      where,
      select: APPOINTMENT_SELECT,
    })
    if (!current) {
      return null
    }
    const row = toRow(current)
    if (row.absenceAnnouncedAt) {
      return row
    }
    const now = new Date()
    const quand = row.startDate.toLocaleString('fr-FR', {
      timeZone: 'UTC',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    })
    const motif = input.note ? ` Motif donné : « ${input.note} ».` : ''
    await this.prisma.$transaction([
      this.prisma.appointmentPatient.updateMany({
        where,
        data: { absenceAnnouncedAt: now, absenceNote: input.note },
      }),
      this.prisma.task.create({
        data: {
          ...scope,
          text: `Absence annoncée depuis l'espace patient : ${row.title}, ${quand}.${motif}`,
          patientId: input.patientId,
        },
      }),
    ])
    return { ...row, absenceAnnouncedAt: now }
  }

  async documentFile(
    patientId: string,
    documentId: string,
  ): Promise<PatientDocumentFile | null> {
    const where = { ...this.scope, patientId, id: documentId }
    const document = await this.prisma.patientDocument.findFirst({
      where,
      select: { fileName: true, mimeType: true, bytes: true, readAt: true },
    })
    if (!document) {
      return null
    }
    if (!document.readAt) {
      await this.prisma.patientDocument.updateMany({
        where,
        data: { readAt: new Date() },
      })
    }
    return document
  }

  // Même entrée que le greffon de tenant (`enter`) : la garde patient pose un service à la fois.
  async runAs<T>(tenant: Tenant, fn: () => Promise<T>): Promise<T> {
    this.tenantContext.enter(tenant)
    return await fn()
  }
}

export { PatientSpaceRepository }
