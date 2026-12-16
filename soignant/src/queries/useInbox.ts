import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useMemo } from 'react'

import { InboxApi, type ServiceRef } from '@/api/inbox.api.ts'
import { SLOT } from '@/constants/process.constant.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import type {
  AnnouncedAbsence,
  ConvocationToSend,
  CreateTaskInput,
  Notification,
  Task,
} from '@/types/task.ts'

export type InboxService = ServiceRef & {
  name: string
  canTasks: boolean
  canWriteTasks: boolean
  canConvocations: boolean
  canWriteConvocations: boolean
  // Les metiers (Soignant) que j'incarne dans ce service, pour « pour moi » et la pastille.
  soignantIds: string[]
}
export type InboxTask = Task & { service: InboxService }
export type InboxConvocation = ConvocationToSend & { service: InboxService }
export type InboxAbsence = AnnouncedAbsence & { service: InboxService }
export type InboxNotification = Notification & { service: InboxService }

const live = { refetchInterval: 60_000, refetchOnWindowFocus: true } as const
// Cles exactes de la spec (Front > Donnees) : ['taches', serviceId] et ['notifications', serviceId].
const keys = {
  tasks: (s: ServiceRef) => ['taches', s.serviceId],
  notifications: (s: ServiceRef) => ['notifications', s.serviceId],
  convocations: (s: ServiceRef) => ['convocations', s.serviceId],
  absences: (s: ServiceRef) => ['absences-annoncees', s.serviceId],
}

// Vraies affectations seulement : ni coordinateur implicite, ni octroi temporaire.
export const useInboxServices = (): InboxService[] => {
  const user = useAuthStore((state) => state.user)
  return useMemo(
    () =>
      (user?.establishments ?? []).flatMap((e) =>
        e.services
          .filter((s) => s.affecte !== false)
          .map((s) => ({
            establishmentId: e.id,
            serviceId: s.id,
            name: s.name,
            canTasks: s.permissions.includes('tasks:read'),
            canWriteTasks: s.permissions.includes('tasks:write'),
            canConvocations:
              s.permissions.includes('tasks:read') &&
              s.permissions.includes('patient:read'),
            canWriteConvocations: s.permissions.includes('appointment:write'),
            soignantIds: s.soignantIds ?? [],
          })),
      ),
    [user],
  )
}

export const useTasks = (services: InboxService[]) => {
  const withTasks = services.filter((s) => s.canTasks)
  return useQueries({
    queries: withTasks.map((s) => ({
      queryKey: keys.tasks(s),
      queryFn: () => InboxApi.tasks(s),
      ...live,
    })),
    combine: (results) => ({
      tasks: results.flatMap((r, i) =>
        (r.data ?? []).map((t) => ({
          ...t,
          service: withTasks[i] as InboxService,
        })),
      ),
      isLoading: results.some((r) => r.isLoading),
    }),
  })
}

// Ordre total : à heure égale, une ligne cochée garde sa place au lieu de filer en fin de groupe.
export const byAppointmentDate = (a: ConvocationToSend, b: ConvocationToSend) =>
  a.appointment.startDate.localeCompare(b.appointment.startDate) ||
  a.patient.lastName.localeCompare(b.patient.lastName) ||
  a.patient.firstName.localeCompare(b.patient.firstName) ||
  a.id.localeCompare(b.id)

export const useConvocations = (services: InboxService[], enabled: boolean) => {
  const withConvocations = services.filter((s) => s.canConvocations)
  return useQueries({
    queries: withConvocations.map((s) => ({
      queryKey: keys.convocations(s),
      queryFn: () => InboxApi.convocations(s),
      enabled,
      ...live,
    })),
    combine: (results) =>
      results
        .flatMap((r, i) =>
          (r.data ?? []).map((c) => ({
            ...c,
            service: withConvocations[i] as InboxService,
          })),
        )
        .sort(byAppointmentDate),
  })
}

// Mêmes droits que les convocations : lire les patients et les tâches du service.
export const useAbsences = (services: InboxService[]) => {
  const avecDroit = services.filter((s) => s.canConvocations)
  return useQueries({
    queries: avecDroit.map((s) => ({
      queryKey: keys.absences(s),
      queryFn: () => InboxApi.absences(s),
      ...live,
    })),
    combine: (results) =>
      results.flatMap((r, i) =>
        (r.data ?? []).map((a) => ({
          ...a,
          service: avecDroit[i] as InboxService,
        })),
      ),
  })
}

export const useNotifications = (services: InboxService[]) =>
  useQueries({
    queries: services.map((s) => ({
      queryKey: keys.notifications(s),
      queryFn: () => InboxApi.notifications(s),
      ...live,
    })),
    combine: (results) => ({
      notifications: results.flatMap((r, i) =>
        (r.data ?? []).map((n) => ({
          ...n,
          service: services[i] as InboxService,
        })),
      ),
    }),
  })

export const useServiceMembers = (service: InboxService | undefined) =>
  useQuery({
    queryKey: ['inbox', 'membres', service?.serviceId],
    queryFn: () => InboxApi.members(service as InboxService),
    enabled: service !== undefined,
    staleTime: 5 * 60_000,
  }).data ?? []

export const useServiceSoignants = (service: InboxService | undefined) =>
  useQuery({
    queryKey: ['inbox', 'soignants', service?.serviceId],
    queryFn: () => InboxApi.soignants(service as InboxService),
    enabled: service !== undefined,
    staleTime: 5 * 60_000,
  }).data ?? []

export const useServicePatients = (
  service: InboxService | undefined,
  enabled: boolean,
) =>
  useQuery({
    queryKey: ['inbox', 'patients', service?.serviceId],
    queryFn: () => InboxApi.patients(service as InboxService),
    enabled: enabled && service !== undefined,
    staleTime: 5 * 60_000,
  }).data ?? []

export const useInboxMutations = () => {
  const client = useQueryClient()
  const refreshTasks = (s: ServiceRef) =>
    client.invalidateQueries({ queryKey: keys.tasks(s) })
  const refreshNotifications = (s: ServiceRef) =>
    client.invalidateQueries({ queryKey: keys.notifications(s) })
  return {
    createTask: useMutation({
      mutationFn: ({
        service,
        input,
      }: {
        service: InboxService
        input: CreateTaskInput
      }) => InboxApi.createTask(service, input),
      onSuccess: (_task, { service }) => refreshTasks(service),
    }),
    updateTask: useMutation({
      mutationFn: ({
        task,
        input,
      }: {
        task: InboxTask
        input: CreateTaskInput
      }) => InboxApi.updateTask(task.service, task.id, input),
      onSuccess: (_task, { task }) => refreshTasks(task.service),
    }),
    deleteTask: useMutation({
      mutationFn: (task: InboxTask) =>
        InboxApi.deleteTask(task.service, task.id),
      onSettled: (_r, _e, task) => refreshTasks(task.service),
    }),
    setTaskDone: useMutation({
      mutationFn: ({ task, done }: { task: InboxTask; done: boolean }) =>
        InboxApi.setTaskDone(task.service, task.id, done),
      onSettled: (_r, _e, { task }) => refreshTasks(task.service),
    }),
    setConvocationSent: useMutation({
      mutationFn: ({ c, sent }: { c: InboxConvocation; sent: boolean }) =>
        InboxApi.setConvocationSent(c.service, c, sent),
      onSettled: (_r, _e, { c }) =>
        Promise.all([
          client.invalidateQueries({ queryKey: keys.convocations(c.service) }),
          client.invalidateQueries({ queryKey: [SLOT.GET_ALL] }),
        ]),
    }),
    setAbsenceHandled: useMutation({
      mutationFn: ({ a, handled }: { a: InboxAbsence; handled: boolean }) =>
        InboxApi.setAbsenceHandled(a.service, a, handled),
      onSettled: (_r, _e, { a }) =>
        client.invalidateQueries({ queryKey: keys.absences(a.service) }),
    }),
    markRead: useMutation({
      mutationFn: (n: InboxNotification) => InboxApi.markRead(n.service, n.id),
      onSettled: (_r, _e, n) => refreshNotifications(n.service),
    }),
    markAllRead: useMutation({
      mutationFn: (services: InboxService[]) =>
        Promise.all(services.map((s) => InboxApi.markAllRead(s))),
      onSettled: (_r, _e, services) =>
        Promise.all(services.map(refreshNotifications)),
    }),
  }
}
