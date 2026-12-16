import Boom from '@hapi/boom'

import type { IocContainer } from '../../../types/application/ioc'
import type {
  AnnouncedAbsence,
  PatientAccountEntity,
  PatientAppointmentRow,
  PatientDocumentFile,
  PatientDocumentForStaff,
  PatientDocumentSummary,
  PatientParcoursRow,
  PatientPortalLogEntity,
  PatientPortalStats,
  PatientServiceBranding,
  PatientServiceSettings,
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
  portalColor: true,
  portalLogoAssetId: true,
} as const

const SETTINGS = { ...BRANDING, portalAbsenceNotify: true } as const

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

const REVOKED = () => ({
  revokedAt: new Date(),
  tokenVersion: { increment: 1 },
  linkTokenHash: null,
  linkExpiresAt: null,
  codeHash: null,
  codeExpiresAt: null,
})

// Un proche n'a pas de dossier : il lit celui du patient qui l'a invité, et perd l'accès avec lui.
const WITH_OWNER = {
  include: { owner: { select: { patientId: true, revokedAt: true } } },
} as const

type AccountRow = Omit<PatientAccountEntity, 'patientId'> & {
  patientId: string | null
  owner: { patientId: string | null; revokedAt: Date | null } | null
}

function toEntity(row: AccountRow): PatientAccountEntity
function toEntity(row: AccountRow | null): PatientAccountEntity | null
function toEntity(row: AccountRow | null): PatientAccountEntity | null {
  if (!row) {
    return null
  }
  const { owner, ...account } = row
  const patientId = account.patientId ?? owner?.patientId
  if (!patientId) {
    return null
  }
  return {
    ...account,
    patientId,
    revokedAt: account.revokedAt ?? owner?.revokedAt ?? null,
  }
}

const toEntities = (rows: AccountRow[]) =>
  rows.flatMap((row) => toEntity(row) ?? [])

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
    return this.prisma.patientAccount
      .findFirst({
        where: { patientId, establishmentId },
        ...WITH_OWNER,
      })
      .then(toEntity)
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

  async upsertInvitation(input: {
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
    return toEntity(
      await this.prisma.patientAccount.upsert({
        where: { patientId: input.patientId },
        create: {
          ...lien,
          establishmentId,
          patientId: input.patientId,
          createdBy: input.createdBy,
        },
        // Réinviter rouvre un accès révoqué ; le compte garde son journal.
        update: { ...lien, revokedAt: null },
        ...WITH_OWNER,
      }),
    )
  }

  // Le compte et ceux de ses proches : leur accès tient à celui du patient.
  async revoke(accountId: string): Promise<void> {
    const { establishmentId } = this.scope
    await this.prisma.patientAccount.updateMany({
      where: {
        establishmentId,
        OR: [{ id: accountId }, { ownerId: accountId }],
      },
      data: REVOKED(),
    })
  }

  logsOf(
    accountIds: string[],
    take: number,
  ): Promise<PatientPortalLogEntity[]> {
    return this.prisma.patientPortalLog.findMany({
      where: { accountId: { in: accountIds } },
      select: {
        id: true,
        accountId: true,
        action: true,
        detail: true,
        createdAt: true,
      },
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

  pushDeviceCount(accountId: string): Promise<number> {
    return this.prisma.patientPushSubscription.count({ where: { accountId } })
  }

  // Côté soignant : avec l'auteur du partage, résolu en nom.
  async documentsForStaff(
    patientId: string,
  ): Promise<PatientDocumentForStaff[]> {
    const rows = await this.prisma.patientDocument.findMany({
      where: { ...this.scope, patientId },
      select: { ...DOCUMENT_SUMMARY, sharedBy: true },
      orderBy: { sharedAt: 'desc' },
    })
    const users = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.sharedBy))] } },
      select: { id: true, firstName: true, lastName: true, email: true },
    })
    const nom = new Map(
      users.map((u) => [
        u.id,
        [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email,
      ]),
    )
    return rows.map(({ sharedBy, ...r }) => ({
      ...r,
      sharedByName: nom.get(sharedBy) ?? null,
    }))
  }

  // Côté soignant : le fichier tel que remis, sans le marquer lu.
  staffDocumentFile(
    patientId: string,
    documentId: string,
  ): Promise<PatientDocumentFile | null> {
    return this.prisma.patientDocument.findFirst({
      where: { ...this.scope, patientId, id: documentId },
      select: { fileName: true, mimeType: true, bytes: true },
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

  serviceSettings(): Promise<PatientServiceSettings> {
    const { serviceId, establishmentId } = this.scope
    return this.prisma.service.findUniqueOrThrow({
      where: { id_establishmentId: { id: serviceId, establishmentId } },
      select: SETTINGS,
    })
  }

  updateServiceSettings(input: {
    portalPhone: string | null
    portalHours: string | null
    portalAbsenceDelayHours: number
    portalColor: string | null
    portalLogoAssetId: string | null
    portalAbsenceNotify: string[]
  }): Promise<PatientServiceSettings> {
    const { serviceId, establishmentId } = this.scope
    return this.prisma.service.update({
      where: { id_establishmentId: { id: serviceId, establishmentId } },
      data: input,
      select: SETTINGS,
    })
  }

  async imageOfService(assetId: string): Promise<boolean> {
    const found = await this.prisma.pdfAsset.findFirst({
      where: { ...this.scope, id: assetId },
      select: { id: true },
    })
    return found !== null
  }

  async rolesOfService(ids: string[]): Promise<string[]> {
    const rows = await this.prisma.serviceRoleDef.findMany({
      where: { serviceId: this.scope.serviceId, id: { in: ids } },
      select: { id: true },
    })
    return rows.map((r) => r.id)
  }

  // Comptes invités et ouverts (non révoqués) ; absences annoncées depuis `since`.
  async portalStats(since: Date): Promise<PatientPortalStats> {
    const { serviceId, establishmentId } = this.scope
    const comptes = {
      establishmentId,
      revokedAt: null,
      patient: { serviceFiles: { some: { serviceId } } },
    }
    const [invites, ouverts, absences] = await Promise.all([
      this.prisma.patientAccount.count({ where: comptes }),
      this.prisma.patientAccount.count({
        where: { ...comptes, lastLoginAt: { not: null } },
      }),
      this.prisma.appointmentPatient.count({
        where: { ...this.scope, absenceAnnouncedAt: { gte: since } },
      }),
    ])
    return { invites, ouverts, absences }
  }

  // Le logo du service, lu par ses patients.
  async serviceLogo(
    serviceId: string,
  ): Promise<{ mimeType: string; bytes: Uint8Array } | null> {
    const { establishmentId } = this.tenantContext.establishmentScope()
    const service = await this.prisma.service.findUnique({
      where: { id_establishmentId: { id: serviceId, establishmentId } },
      select: { portalLogoAssetId: true },
    })
    if (!service?.portalLogoAssetId) {
      return null
    }
    return this.prisma.pdfAsset.findFirst({
      where: { id: service.portalLogoAssetId, serviceId, establishmentId },
      select: { mimeType: true, bytes: true },
    })
  }

  // ---- Côté patient, sans contexte ----

  findAccountById(id: string): Promise<PatientAccountEntity | null> {
    return this.prisma.patientAccount
      .findUnique({ where: { id }, ...WITH_OWNER })
      .then(toEntity)
  }

  // Les retirés aussi pour l'équipe : leurs actions restent au journal du patient.
  caregiversOf(
    ownerId: string,
    withRevoked = false,
  ): Promise<PatientAccountEntity[]> {
    return this.prisma.patientAccount
      .findMany({
        where: { ownerId, ...(withRevoked ? {} : { revokedAt: null }) },
        orderBy: { createdAt: 'asc' },
        ...WITH_OWNER,
      })
      .then(toEntities)
  }

  async createCaregiver(
    owner: PatientAccountEntity,
    input: {
      email: string
      name: string
      relation: string | null
      scopes: string[]
      linkTokenHash: string
      linkExpiresAt: Date
    },
  ): Promise<PatientAccountEntity> {
    return toEntity(
      await this.prisma.patientAccount.create({
        data: {
          establishmentId: owner.establishmentId,
          ownerId: owner.id,
          createdBy: `patient:${owner.id}`,
          email: input.email,
          caregiverName: input.name,
          caregiverRelation: input.relation,
          caregiverScopes: input.scopes,
          linkTokenHash: input.linkTokenHash,
          linkExpiresAt: input.linkExpiresAt,
        },
        ...WITH_OWNER,
      }),
    )
  }

  // Bornée au patient qui l'a invité : un proche d'un autre patient n'est jamais touché.
  async updateCaregiver(
    ownerId: string,
    caregiverId: string,
    data: { scopes: string[] } | 'revoke',
  ): Promise<boolean> {
    const { count } = await this.prisma.patientAccount.updateMany({
      where: { id: caregiverId, ownerId, revokedAt: null },
      data: data === 'revoke' ? REVOKED() : { caregiverScopes: data.scopes },
    })
    return count > 0
  }

  async revokeCaregiversOf(ownerId: string): Promise<void> {
    await this.prisma.patientAccount.updateMany({
      where: { ownerId, revokedAt: null },
      data: REVOKED(),
    })
  }

  findAccountByLinkHash(hash: string): Promise<PatientAccountEntity | null> {
    return this.prisma.patientAccount
      .findUnique({ where: { linkTokenHash: hash }, ...WITH_OWNER })
      .then(toEntity)
  }

  findActiveAccountsByEmail(email: string): Promise<PatientAccountEntity[]> {
    return this.prisma.patientAccount
      .findMany({
        where: { email: email.toLowerCase(), revokedAt: null },
        ...WITH_OWNER,
      })
      .then((rows) => toEntities(rows).filter((a) => a.revokedAt === null))
  }

  async updateAccount(
    id: string,
    data: Parameters<PatientSpaceRepositoryInterface['updateAccount']>[1],
  ): Promise<PatientAccountEntity> {
    const { bumpTokenVersion, ...rest } = data
    return toEntity(
      await this.prisma.patientAccount.update({
        where: { id },
        data: {
          ...rest,
          ...(bumpTokenVersion ? { tokenVersion: { increment: 1 } } : {}),
        },
        ...WITH_OWNER,
      }),
    )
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

  // Marque l'absence ; l'équipe la retrouve dans l'onglet Absences des Tâches.
  async announceAbsence(input: {
    patientId: string
    appointmentPatientId: string
    note: string | null
  }): Promise<AnnouncedAbsence | null> {
    const where = {
      ...this.scope,
      id: input.appointmentPatientId,
      patientId: input.patientId,
    }
    const current = await this.prisma.appointmentPatient.findFirst({
      where,
      select: { ...APPOINTMENT_SELECT, appointmentId: true },
    })
    if (!current) {
      return null
    }
    const row = toRow(current)
    if (row.absenceAnnouncedAt) {
      return { row, appointmentId: current.appointmentId, created: false }
    }
    const now = new Date()
    await this.prisma.appointmentPatient.updateMany({
      where,
      data: { absenceAnnouncedAt: now, absenceNote: input.note },
    })
    return {
      row: { ...row, absenceAnnouncedAt: now },
      appointmentId: current.appointmentId,
      created: true,
    }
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
