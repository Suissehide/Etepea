import Boom from '@hapi/boom'

import type { IocContainer } from '../types/application/ioc'
import type {
  TaskCreateDomain,
  TaskDomainInterface,
  TaskDTO,
} from '../types/domain/task.domain.interface'
import type { MembershipRepositoryInterface } from '../types/infra/orm/repositories/membership.repository.interface'
import type { SoignantRepositoryInterface } from '../types/infra/orm/repositories/soignant.repository.interface'
import type {
  TaskEntityRepo,
  TaskRepositoryInterface,
} from '../types/infra/orm/repositories/task.repository.interface'
import type { UserRepositoryInterface } from '../types/infra/orm/repositories/user.repository.interface'
import type { TenantContextInterface } from '../types/utils/tenant-context'
import { allows } from '../utils/notification-prefs'

const DONE_WINDOW_MS = 30 * 86_400_000

class TaskDomain implements TaskDomainInterface {
  private readonly taskRepository: TaskRepositoryInterface
  private readonly membershipRepository: MembershipRepositoryInterface
  private readonly soignantRepository: SoignantRepositoryInterface
  private readonly userRepository: UserRepositoryInterface
  private readonly tenantContext: TenantContextInterface

  constructor({
    taskRepository,
    membershipRepository,
    soignantRepository,
    userRepository,
    tenantContext,
  }: IocContainer) {
    this.taskRepository = taskRepository
    this.membershipRepository = membershipRepository
    this.soignantRepository = soignantRepository
    this.userRepository = userRepository
    this.tenantContext = tenantContext
  }

  async findAll(): Promise<TaskDTO[]> {
    return this.toDTOs(
      await this.taskRepository.findAll(new Date(Date.now() - DONE_WINDOW_MS)),
    )
  }

  async create(input: TaskCreateDomain): Promise<TaskDTO> {
    const { userId } = this.tenantContext.current()
    const r = await this.resolve(input)
    const task = await this.taskRepository.createWithMentions({
      text: input.text,
      authorId: userId,
      assigneeIds:
        r.assigneeIds.length > 0 || r.soignantIds.length > 0
          ? r.assigneeIds
          : [userId],
      soignantIds: r.soignantIds,
      notifyUserIds: await this.notifiable(
        r.recipients(r.assigneeIds, r.soignantIds),
      ),
      patientId: input.patientId ?? null,
      dueDate: input.dueDate ? new Date(`${input.dueDate}T00:00:00Z`) : null,
    })
    return (await this.toDTOs([task]))[0] as TaskDTO
  }

  // Modification : seules les personnes nouvellement mentionnées sont notifiées.
  async update(taskId: string, input: TaskCreateDomain): Promise<TaskDTO> {
    const { userId } = this.tenantContext.current()
    const before = await this.taskRepository.findByID(taskId)
    const r = await this.resolve(input)
    const already = new Set(
      r.recipients(
        before.assignees.map((a) => a.userId),
        before.soignants.map((x) => x.soignantId),
      ),
    )
    const task = await this.taskRepository.updateWithMentions(taskId, {
      text: input.text,
      authorId: userId,
      assigneeIds:
        r.assigneeIds.length > 0 || r.soignantIds.length > 0
          ? r.assigneeIds
          : [before.authorId ?? userId],
      soignantIds: r.soignantIds,
      notifyUserIds: await this.notifiable(
        r
          .recipients(r.assigneeIds, r.soignantIds)
          .filter((id) => !already.has(id)),
      ),
      patientId: input.patientId ?? null,
      dueDate: input.dueDate ? new Date(`${input.dueDate}T00:00:00Z`) : null,
    })
    return (await this.toDTOs([task]))[0] as TaskDTO
  }

  // Vérifie les mentions et le patient ; `recipients` donne les comptes à notifier pour des mentions.
  private async resolve(input: TaskCreateDomain) {
    const { userId } = this.tenantContext.current()
    const assigneeIds = [...new Set(input.assigneeIds)]
    const soignantIds = [...new Set(input.soignantIds)]
    const members = await this.membershipRepository.findTaskMembers()
    const active = members.filter(
      (m) => m.establishmentMembership.user.deactivatedAt === null,
    )
    if (assigneeIds.length > 0) {
      const eligible = new Set(
        active.map((m) => m.establishmentMembership.user.id),
      )
      if (assigneeIds.some((id) => !eligible.has(id))) {
        throw Boom.badRequest(
          'Assignee is not an active member of this service',
        )
      }
    }
    if (soignantIds.length > 0) {
      const actifs = new Set(
        (await this.soignantRepository.findAll(false)).map((s) => s.id),
      )
      if (soignantIds.some((id) => !actifs.has(id))) {
        throw Boom.badRequest(
          'Soignant is not an active soignant of this service',
        )
      }
    }
    if (
      input.patientId &&
      !(await this.taskRepository.isPatientInService(input.patientId))
    ) {
      throw Boom.badRequest('Patient is not followed in this service')
    }
    // Les personnes taguées, plus les membres actifs qui incarnent un des métiers tagués ; jamais soi-même.
    const recipients = (users: string[], metiers: string[]) =>
      [
        ...new Set([
          ...users,
          ...active
            .filter((m) => m.soignantIds.some((id) => metiers.includes(id)))
            .map((m) => m.establishmentMembership.user.id),
        ]),
      ].filter((id) => id !== userId)
    return { assigneeIds, soignantIds, recipients }
  }

  // MENTION obéit aussi à la préférence `mention`.
  private async notifiable(candidateIds: string[]) {
    const { serviceId } = this.tenantContext.scope()
    const prefs =
      await this.userRepository.findNotificationPrefsMany(candidateIds)
    return candidateIds.filter((id) => {
      const p = prefs.get(id)
      return p ? allows(p, 'MENTION', serviceId) : true
    })
  }

  async setDone(taskId: string, done: boolean): Promise<TaskDTO> {
    const task = await this.taskRepository.setDone(
      taskId,
      done ? new Date() : null,
    )
    return (await this.toDTOs([task]))[0] as TaskDTO
  }

  delete(taskId: string): Promise<void> {
    return this.taskRepository.delete(taskId)
  }

  private async toDTOs(tasks: TaskEntityRepo[]): Promise<TaskDTO[]> {
    const ids = [
      ...new Set(tasks.flatMap((t) => (t.patientId ? [t.patientId] : []))),
    ]
    const patients = new Map(
      (ids.length > 0
        ? await this.taskRepository.findPatientNames(ids)
        : []
      ).map((p) => [p.id, p]),
    )
    return tasks.map((t) => ({
      id: t.id,
      text: t.text,
      authorId: t.authorId,
      assigneeIds: t.assignees.map((a) => a.userId),
      soignantIds: t.soignants.map((s) => s.soignantId),
      patient: (t.patientId && patients.get(t.patientId)) || null,
      dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null,
      doneAt: t.doneAt,
      createdAt: t.createdAt,
    }))
  }
}

export { TaskDomain }
