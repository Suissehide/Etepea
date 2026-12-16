import { randomInt } from 'node:crypto'
import Boom from '@hapi/boom'
import dayjs from 'dayjs'

import {
  patientCaregiverInvitationMail,
  patientCodeMail,
  patientInvitationMail,
} from '../infra/mail/templates'
import type { Config } from '../types/application/config'
import type { IocContainer } from '../types/application/ioc'
import type { NotificationDispatcherInterface } from '../types/domain/notificationDispatcher.interface'
import type {
  PatientAppointment,
  PatientCaregiver,
  PatientCaregiverInput,
  PatientJwtPayload,
  PatientLoginStart,
  PatientMe,
  PatientParcours,
  PatientPortalSettings,
  PatientPortalSettingsInput,
  PatientPortalStatus,
  PatientServiceInfo,
  PatientSpaceDomainInterface,
  PatientTokens,
} from '../types/domain/patientSpace.domain.interface'
import type { MailerInterface } from '../types/infra/mail/mailer.interface'
import type {
  PatientAccountEntity,
  PatientAppointmentRow,
  PatientServiceBranding,
  PatientSpaceRepositoryInterface,
} from '../types/infra/orm/repositories/patientSpace.repository.interface'
import type { Tenant } from '../types/utils/tenant-context'
import { generateJwt, verifyJwt } from '../utils/auth-helper'
import { sessionInstant } from '../utils/date'
import { educationSchema } from '../utils/education'
import { randomToken, sha256Hex } from '../utils/hash'
import {
  type CaregiverScope,
  MAX_CAREGIVERS,
  NOTIFY_SESSION,
} from '../utils/patient-portal'

const AUDIENCE = 'patient'
const INVITATION_VALIDITY_MS = 30 * 24 * 60 * 60 * 1000
const REQUEST_VALIDITY_MS = 7 * 24 * 60 * 60 * 1000
const CODE_VALIDITY_MS = 10 * 60 * 1000
const MAX_CODE_ATTEMPTS = 5
const ACCESS_TTL = '15m'
const REFRESH_TTL = '7d'
// Un document au-delà : refusé avant décodage.
export const PATIENT_DOCUMENT_MAX_BYTES = 8 * 1024 * 1024

const INVALID_LINK = 'Invalid or expired link'

export const maskEmail = (email: string): string => {
  const [local = '', domain = ''] = email.split('@')
  const head = local.slice(0, Math.min(2, local.length))
  const dot = domain.lastIndexOf('.')
  const tld = dot >= 0 ? domain.slice(dot) : ''
  return `${head}…@…${tld}`
}

const toServiceInfo = (b: PatientServiceBranding): PatientServiceInfo => ({
  id: b.id,
  name: b.name,
  phone: b.portalPhone,
  hours: b.portalHours,
  absenceDelayHours: b.portalAbsenceDelayHours,
  color: b.portalColor,
  logoId: b.portalLogoAssetId,
})

// Heure murale de Paris écrite en UTC, comme les séances (voir utils/date.ts).
const parisWallClockNow = (): Date =>
  dayjs
    .utc(
      new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }),
      'YYYY-MM-DD HH:mm:ss',
    )
    .toDate()

const isLive = (account: PatientAccountEntity | null) =>
  account !== null && account.revokedAt === null

// Le patient voit tout ; un proche, ce que le patient lui a ouvert.
const can = (account: PatientAccountEntity, scope: CaregiverScope) =>
  account.ownerId === null || account.caregiverScopes.includes(scope)

const toCaregiver = (a: PatientAccountEntity): PatientCaregiver => ({
  id: a.id,
  name: a.caregiverName ?? a.email,
  relation: a.caregiverRelation,
  email: a.email,
  scopes: a.caregiverScopes,
  createdAt: a.createdAt,
  lastLoginAt: a.lastLoginAt,
  invitationPending: a.lastLoginAt === null && a.linkExpiresAt !== null,
})

class PatientSpaceDomain implements PatientSpaceDomainInterface {
  private readonly repo: PatientSpaceRepositoryInterface
  private readonly mailer: MailerInterface
  private readonly config: Config
  private readonly notifications: NotificationDispatcherInterface

  constructor({
    patientSpaceRepository,
    mailer,
    config,
    notificationDispatcher,
  }: IocContainer) {
    this.repo = patientSpaceRepository
    this.mailer = mailer
    this.config = config
    this.notifications = notificationDispatcher
  }

  // Fragment `#` : le jeton n'atteint jamais un serveur ni un journal d'accès.
  private linkFor(token: string): string {
    return `${this.config.patientUrl}/i#${token}`
  }

  private tokens(account: PatientAccountEntity): PatientTokens {
    const payload: PatientJwtPayload = {
      sub: account.id,
      tv: account.tokenVersion,
    }
    return {
      accessToken: generateJwt(payload, this.config.jwtSecret, {
        expiresIn: ACCESS_TTL,
        audience: AUDIENCE,
      }),
      refreshToken: generateJwt(payload, this.config.jwtRefreshSecret, {
        expiresIn: REFRESH_TTL,
        audience: AUDIENCE,
      }),
    }
  }

  private async accountFromToken(
    token: string,
    secret: string,
  ): Promise<PatientAccountEntity> {
    let payload: PatientJwtPayload
    try {
      payload = verifyJwt<PatientJwtPayload>(token, secret, {
        audience: AUDIENCE,
      })
    } catch {
      throw Boom.unauthorized('Invalid patient session')
    }
    const account = await this.repo.findAccountById(payload.sub)
    if (!(account && isLive(account))) {
      throw Boom.unauthorized('Patient access revoked')
    }
    if (payload.tv !== account.tokenVersion) {
      throw Boom.unauthorized('Session revoked')
    }
    return account
  }

  // Un tenant par service qui suit le patient ; à défaut, l'établissement seul.
  private async tenantsOf(
    account: PatientAccountEntity,
  ): Promise<[Tenant, ...Tenant[]]> {
    const serviceIds = await this.repo.servicesOfPatient(
      account.establishmentId,
      account.patientId,
    )
    const base = {
      userId: `patient:${account.id}`,
      establishmentId: account.establishmentId,
      establishmentRole: 'MEMBER' as const,
      soignantIds: [],
    }
    if (serviceIds.length === 0) {
      return [{ ...base, serviceId: null, servicePermissions: null }]
    }
    const [first, ...rest] = serviceIds.map((serviceId) => ({
      ...base,
      serviceId,
      servicePermissions: [],
    }))
    return [first as Tenant, ...rest]
  }

  private async tenantOfService(
    account: PatientAccountEntity,
    serviceId: string,
  ): Promise<Tenant> {
    const tenant = (await this.tenantsOf(account)).find(
      (t) => t.serviceId === serviceId,
    )
    if (!tenant) {
      throw Boom.notFound()
    }
    return tenant
  }

  private async issueLink(
    account: PatientAccountEntity,
    validityMs: number,
  ): Promise<string> {
    const token = randomToken(32)
    await this.repo.updateAccount(account.id, {
      linkTokenHash: sha256Hex(token),
      linkExpiresAt: new Date(Date.now() + validityMs),
      codeHash: null,
      codeExpiresAt: null,
      codeAttempts: 0,
    })
    return token
  }

  private async accountFromLink(token: string): Promise<PatientAccountEntity> {
    const account = await this.repo.findAccountByLinkHash(sha256Hex(token))
    if (
      !(account && isLive(account)) ||
      !account.linkExpiresAt ||
      account.linkExpiresAt.getTime() < Date.now()
    ) {
      throw Boom.unauthorized(INVALID_LINK)
    }
    return account
  }

  private codeHash(account: PatientAccountEntity, code: string): string {
    return sha256Hex(`${account.id}:${code}`)
  }

  // ---- Connexion ----

  // Ne dit jamais si l'adresse est connue : même réponse dans tous les cas.
  async requestLink(email: string): Promise<void> {
    const accounts = await this.repo.findActiveAccountsByEmail(email)
    for (const account of accounts) {
      const token = await this.issueLink(account, REQUEST_VALIDITY_MS)
      this.mailer.send(
        'patient-link',
        patientInvitationMail({ to: account.email, link: this.linkFor(token) }),
      )
    }
  }

  async startLogin(token: string): Promise<PatientLoginStart> {
    const account = await this.accountFromLink(token)
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0')
    await this.repo.updateAccount(account.id, {
      codeHash: this.codeHash(account, code),
      codeExpiresAt: new Date(Date.now() + CODE_VALIDITY_MS),
      codeAttempts: 0,
    })
    this.mailer.send(
      'patient-code',
      patientCodeMail({ to: account.email, code }),
    )
    const [tenant] = await this.tenantsOf(account)
    const service = tenant.serviceId
      ? await this.repo.runAs(tenant, async () =>
          toServiceInfo(
            await this.repo.serviceBranding(tenant.serviceId as string),
          ),
        )
      : null
    return {
      maskedEmail: maskEmail(account.email),
      establishmentName: await this.repo.establishmentName(
        account.establishmentId,
      ),
      service,
    }
  }

  async verifyCode(
    token: string,
    code: string,
  ): Promise<PatientTokens & { me: PatientMe }> {
    const account = await this.accountFromLink(token)
    const expired =
      !account.codeHash ||
      !account.codeExpiresAt ||
      account.codeExpiresAt.getTime() < Date.now() ||
      account.codeAttempts >= MAX_CODE_ATTEMPTS
    if (expired) {
      throw Boom.unauthorized('Code expired')
    }
    if (account.codeHash !== this.codeHash(account, code)) {
      const attempts = account.codeAttempts + 1
      await this.repo.updateAccount(account.id, {
        codeAttempts: attempts,
        ...(attempts >= MAX_CODE_ATTEMPTS
          ? { codeHash: null, codeExpiresAt: null }
          : {}),
      })
      throw Boom.unauthorized('Invalid code')
    }
    // Lien et code à usage unique.
    const logged = await this.repo.updateAccount(account.id, {
      linkTokenHash: null,
      linkExpiresAt: null,
      codeHash: null,
      codeExpiresAt: null,
      codeAttempts: 0,
      lastLoginAt: new Date(),
    })
    await this.repo.log(account.id, 'connexion')
    return { ...this.tokens(logged), me: await this.me(logged) }
  }

  async refresh(
    refreshToken: string,
  ): Promise<PatientTokens & { me: PatientMe }> {
    const account = await this.accountFromToken(
      refreshToken,
      this.config.jwtRefreshSecret,
    )
    return { ...this.tokens(account), me: await this.me(account) }
  }

  authenticate(accessToken: string): Promise<PatientAccountEntity> {
    return this.accountFromToken(accessToken, this.config.jwtSecret)
  }

  async signOut(account: PatientAccountEntity): Promise<void> {
    await this.repo.updateAccount(account.id, { bumpTokenVersion: true })
    await this.repo.log(account.id, 'deconnexion')
  }

  // ---- Espace du patient ----

  async me(account: PatientAccountEntity): Promise<PatientMe> {
    const tenants = await this.tenantsOf(account)
    const identity = await this.repo.runAs(tenants[0], async () => {
      return await this.repo.patientIdentity(account.patientId)
    })
    const services: PatientServiceInfo[] = []
    for (const tenant of tenants) {
      if (tenant.serviceId) {
        const serviceId = tenant.serviceId
        services.push(
          await this.repo.runAs(tenant, async () =>
            toServiceInfo(await this.repo.serviceBranding(serviceId)),
          ),
        )
      }
    }
    return {
      proche: account.ownerId
        ? {
            name: account.caregiverName ?? account.email,
            scopes: account.caregiverScopes,
          }
        : null,
      ...identity,
      email: account.email,
      termsAcceptedAt: account.termsAcceptedAt,
      termsVersion: account.termsVersion,
      establishmentName: await this.repo.establishmentName(
        account.establishmentId,
      ),
      services,
    }
  }

  async acceptTerms(
    account: PatientAccountEntity,
    version: string,
  ): Promise<PatientMe> {
    const updated = await this.repo.updateAccount(account.id, {
      termsAcceptedAt: new Date(),
      termsVersion: version,
    })
    await this.repo.log(account.id, 'conditions.acceptees', version)
    return this.me(updated)
  }

  async renounce(account: PatientAccountEntity): Promise<void> {
    await this.repo.updateAccount(account.id, {
      revokedAt: new Date(),
      bumpTokenVersion: true,
    })
    await this.repo.revokeCaregiversOf(account.id)
    await this.repo.log(account.id, 'renoncement')
  }

  private toAppointment(
    account: PatientAccountEntity,
    row: PatientAppointmentRow,
    delayHours: number,
  ): PatientAppointment {
    const limit =
      sessionInstant(row.startDate).getTime() - delayHours * 60 * 60 * 1000
    return {
      ...row,
      canAnnounceAbsence:
        can(account, 'absence') &&
        !row.absenceAnnouncedAt &&
        Date.now() < limit,
    }
  }

  async appointments(
    account: PatientAccountEntity,
  ): Promise<PatientAppointment[]> {
    if (!can(account, 'agenda')) {
      return []
    }
    const from = dayjs.utc(parisWallClockNow()).startOf('day').toDate()
    const all: PatientAppointment[] = []
    for (const tenant of await this.tenantsOf(account)) {
      const serviceId = tenant.serviceId
      if (!serviceId) {
        continue
      }
      const rows = await this.repo.runAs(tenant, async () => {
        const branding = await this.repo.serviceBranding(serviceId)
        const list = await this.repo.appointmentsOf(account.patientId, from)
        return list.map((row) =>
          this.toAppointment(account, row, branding.portalAbsenceDelayHours),
        )
      })
      all.push(...rows)
    }
    await this.repo.log(account.id, 'agenda.consulte')
    return all.sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
  }

  async parcours(account: PatientAccountEntity): Promise<PatientParcours[]> {
    if (!can(account, 'agenda')) {
      return []
    }
    const now = parisWallClockNow().getTime()
    const all: PatientParcours[] = []
    for (const tenant of await this.tenantsOf(account)) {
      const serviceId = tenant.serviceId
      if (!serviceId) {
        continue
      }
      all.push(
        await this.repo.runAs(tenant, async () => {
          const branding = await this.repo.serviceBranding(serviceId)
          const { seances, education } = await this.repo.parcoursOf(
            account.patientId,
          )
          const etatDe = (s: (typeof seances)[number]) => {
            if (s.startDate.getTime() >= now) {
              return 'a_venir' as const
            }
            if (s.present === null) {
              return 'passee' as const
            }
            return s.present ? ('faite' as const) : ('manquee' as const)
          }
          const objectifs =
            educationSchema.safeParse(education).data?.objectifs ?? []
          return {
            serviceId,
            serviceName: branding.name,
            seances: seances.map((s) => ({
              title: s.title,
              startDate: s.startDate,
              etat: etatDe(s),
            })),
            objectifs: objectifs
              .filter((o) => o.statut !== 'abandonne')
              .map((o) => ({
                texte: o.texte,
                statut: o.statut,
                echeance: o.echeance ?? null,
              })),
          }
        }),
      )
    }
    await this.repo.log(account.id, 'parcours.consulte')
    return all
  }

  async announceAbsence(
    account: PatientAccountEntity,
    input: { serviceId: string; appointmentId: string; note: string | null },
  ): Promise<PatientAppointment> {
    if (!can(account, 'absence')) {
      throw Boom.forbidden()
    }
    const tenant = await this.tenantOfService(account, input.serviceId)
    const result = await this.repo.runAs(tenant, async () => {
      const branding = await this.repo.serviceBranding(input.serviceId)
      const current = (
        await this.repo.appointmentsOf(account.patientId, new Date(0))
      ).find((row) => row.id === input.appointmentId)
      if (!current) {
        throw Boom.notFound()
      }
      const before = this.toAppointment(
        account,
        current,
        branding.portalAbsenceDelayHours,
      )
      if (!(before.canAnnounceAbsence || before.absenceAnnouncedAt)) {
        throw Boom.conflict('Too late to announce an absence')
      }
      const announced = await this.repo.announceAbsence({
        patientId: account.patientId,
        appointmentPatientId: input.appointmentId,
        note: input.note,
      })
      if (!announced) {
        throw Boom.notFound()
      }
      if (announced.created) {
        const { portalAbsenceNotify } = await this.repo.serviceSettings()
        this.notifications.absenceAnnounced({
          appointmentId: announced.appointmentId,
          patientId: account.patientId,
          note: input.note,
          recipients: portalAbsenceNotify,
        })
      }
      return this.toAppointment(
        account,
        announced.row,
        branding.portalAbsenceDelayHours,
      )
    })
    await this.repo.log(account.id, 'absence.annoncee', input.appointmentId)
    return result
  }

  async documents(account: PatientAccountEntity) {
    if (!can(account, 'documents')) {
      return []
    }
    const all = []
    for (const tenant of await this.tenantsOf(account)) {
      if (tenant.serviceId) {
        all.push(
          ...(await this.repo.runAs(tenant, async () => {
            return await this.repo.documentsOfPatient(account.patientId)
          })),
        )
      }
    }
    return all.sort((a, b) => b.sharedAt.getTime() - a.sharedAt.getTime())
  }

  async documentFile(
    account: PatientAccountEntity,
    serviceId: string,
    documentId: string,
  ) {
    if (!can(account, 'documents')) {
      throw Boom.notFound()
    }
    const tenant = await this.tenantOfService(account, serviceId)
    const file = await this.repo.runAs(tenant, async () => {
      return await this.repo.documentFile(account.patientId, documentId)
    })
    if (!file) {
      throw Boom.notFound()
    }
    await this.repo.log(account.id, 'document.ouvert', documentId)
    return file
  }

  // ---- Proches (MDS-91) : gérés par le patient seul ----

  private assertPatient(account: PatientAccountEntity) {
    if (account.ownerId !== null) {
      throw Boom.forbidden()
    }
  }

  async caregivers(account: PatientAccountEntity): Promise<PatientCaregiver[]> {
    this.assertPatient(account)
    return (await this.repo.caregiversOf(account.id)).map(toCaregiver)
  }

  async inviteCaregiver(
    account: PatientAccountEntity,
    input: PatientCaregiverInput,
  ): Promise<PatientCaregiver[]> {
    this.assertPatient(account)
    const current = await this.repo.caregiversOf(account.id)
    if (current.length >= MAX_CAREGIVERS) {
      throw Boom.conflict('Too many caregivers')
    }
    const token = randomToken(32)
    await this.repo.createCaregiver(account, {
      email: input.email,
      name: input.name,
      relation: input.relation,
      scopes: input.scopes,
      linkTokenHash: sha256Hex(token),
      linkExpiresAt: new Date(Date.now() + INVITATION_VALIDITY_MS),
    })
    const [tenant] = await this.tenantsOf(account)
    const { firstName } = await this.repo.runAs(tenant, async () => {
      return await this.repo.patientIdentity(account.patientId)
    })
    this.mailer.send(
      'patient-caregiver-invitation',
      patientCaregiverInvitationMail({
        to: input.email,
        link: this.linkFor(token),
        patientFirstName: firstName,
      }),
    )
    await this.repo.log(account.id, 'proche.invite', input.name)
    return this.caregivers(account)
  }

  async updateCaregiver(
    account: PatientAccountEntity,
    caregiverId: string,
    scopes: string[],
  ): Promise<PatientCaregiver[]> {
    this.assertPatient(account)
    if (
      !(await this.repo.updateCaregiver(account.id, caregiverId, { scopes }))
    ) {
      throw Boom.notFound()
    }
    await this.repo.log(account.id, 'proche.modifie', scopes.join(', '))
    return this.caregivers(account)
  }

  async removeCaregiver(
    account: PatientAccountEntity,
    caregiverId: string,
  ): Promise<PatientCaregiver[]> {
    this.assertPatient(account)
    if (!(await this.repo.updateCaregiver(account.id, caregiverId, 'revoke'))) {
      throw Boom.notFound()
    }
    await this.repo.log(account.id, 'proche.retire')
    return this.caregivers(account)
  }

  // ---- Côté soignant ----

  async portalStatus(patientId: string): Promise<PatientPortalStatus> {
    const patient = await this.repo.patientInService(patientId)
    if (!patient) {
      throw Boom.notFound()
    }
    const account = await this.repo.findAccountOfPatient(patientId)
    const proches = account
      ? await this.repo.caregiversOf(account.id, true)
      : []
    const nomDe = new Map(proches.map((p) => [p.id, toCaregiver(p).name]))
    const logs = account
      ? await this.repo.logsOf([account.id, ...nomDe.keys()], 20)
      : []
    return {
      account: account && {
        email: account.email,
        createdAt: account.createdAt,
        revokedAt: account.revokedAt,
        lastLoginAt: account.lastLoginAt,
        termsAcceptedAt: account.termsAcceptedAt,
        termsVersion: account.termsVersion,
        invitationPending:
          account.linkExpiresAt !== null &&
          account.linkExpiresAt.getTime() > Date.now(),
        reminderPush: account.reminderPush,
        reminderEmail: account.reminderEmail,
        pushDevices: await this.repo.pushDeviceCount(account.id),
      },
      logs: logs.map((l) => ({ ...l, by: nomDe.get(l.accountId) ?? null })),
      caregivers: proches.filter((p) => isLive(p)).map(toCaregiver),
      documents: await this.repo.documentsForStaff(patientId),
      patientEmail: patient.email,
    }
  }

  async invite(
    patientId: string,
    input: { email?: string; createdBy: string },
  ): Promise<{ link: string; status: PatientPortalStatus }> {
    const patient = await this.repo.patientInService(patientId)
    if (!patient) {
      throw Boom.notFound()
    }
    const email = input.email ?? patient.email
    if (!email) {
      throw Boom.badRequest('Patient has no e-mail address')
    }
    const token = randomToken(32)
    await this.repo.upsertInvitation({
      patientId,
      email,
      createdBy: input.createdBy,
      linkTokenHash: sha256Hex(token),
      linkExpiresAt: new Date(Date.now() + INVITATION_VALIDITY_MS),
    })
    const link = this.linkFor(token)
    this.mailer.send(
      'patient-invitation',
      patientInvitationMail({ to: email, link }),
    )
    return { link, status: await this.portalStatus(patientId) }
  }

  async revoke(patientId: string): Promise<PatientPortalStatus> {
    const account = await this.repo.findAccountOfPatient(patientId)
    if (!account || !(await this.repo.patientInService(patientId))) {
      throw Boom.notFound()
    }
    await this.repo.revoke(account.id)
    return this.portalStatus(patientId)
  }

  async shareDocument(
    patientId: string,
    input: {
      title: string
      fileName: string
      mimeType: string
      base64: string
      sharedBy: string
    },
  ) {
    if (!(await this.repo.patientInService(patientId))) {
      throw Boom.notFound()
    }
    const bytes = Buffer.from(input.base64, 'base64')
    if (bytes.length === 0 || bytes.length > PATIENT_DOCUMENT_MAX_BYTES) {
      throw Boom.badRequest('Document is empty or too large')
    }
    return this.repo.createDocument({
      patientId,
      title: input.title,
      fileName: input.fileName,
      mimeType: input.mimeType,
      bytes,
      sharedBy: input.sharedBy,
    })
  }

  // Le soignant relit ce qu'il a remis : jamais compté comme une lecture du patient.
  async staffDocumentFile(patientId: string, documentId: string) {
    const file = await this.repo.staffDocumentFile(patientId, documentId)
    if (!file) {
      throw Boom.notFound()
    }
    return file
  }

  async deleteDocument(patientId: string, documentId: string): Promise<void> {
    if (!(await this.repo.deleteDocument(patientId, documentId))) {
      throw Boom.notFound()
    }
  }

  async settings(): Promise<PatientPortalSettings> {
    const [service, stats] = await Promise.all([
      this.repo.serviceSettings(),
      this.repo.portalStats(dayjs().subtract(30, 'day').toDate()),
    ])
    return {
      ...toServiceInfo(service),
      absenceNotify: service.portalAbsenceNotify,
      stats,
    }
  }

  async updateSettings(
    input: PatientPortalSettingsInput,
  ): Promise<PatientPortalSettings> {
    if (input.logoId && !(await this.repo.imageOfService(input.logoId))) {
      throw Boom.badRequest('Image inconnue dans ce service')
    }
    const roles = input.absenceNotify.filter((k) => k !== NOTIFY_SESSION)
    const connus = await this.repo.rolesOfService(roles)
    await this.repo.updateServiceSettings({
      portalPhone: input.phone,
      portalHours: input.hours,
      portalAbsenceDelayHours: input.absenceDelayHours,
      portalColor: input.color,
      portalLogoAssetId: input.logoId,
      portalAbsenceNotify: [
        ...new Set(
          input.absenceNotify.filter(
            (k) => k === NOTIFY_SESSION || connus.includes(k),
          ),
        ),
      ],
    })
    return this.settings()
  }

  async logo(
    account: PatientAccountEntity,
    serviceId: string,
  ): Promise<{ mimeType: string; base64: string }> {
    const tenant = await this.tenantOfService(account, serviceId)
    const image = await this.repo.runAs(tenant, () =>
      this.repo.serviceLogo(serviceId),
    )
    if (!image) {
      throw Boom.notFound()
    }
    return {
      mimeType: image.mimeType,
      base64: Buffer.from(image.bytes).toString('base64'),
    }
  }
}

export { PatientSpaceDomain }
