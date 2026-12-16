export type Task = {
  id: string
  text: string
  authorId: string | null
  assigneeIds: string[]
  soignantIds: string[]
  patient: { id: string; firstName: string; lastName: string } | null
  dueDate: string | null
  doneAt: string | null
  createdAt: string
}

export type ConvocationToSend = {
  id: string
  patient: {
    id: string
    firstName: string
    lastName: string
    birthDate: string | null
  }
  appointment: {
    id: string
    startDate: string
    type: 'ambulatory' | 'hospital' | 'telephonic' | null
    subThematic: { name: string } | null
    slot: { thematic: { name: string } | null }
  }
}

// Absence annoncée par le patient depuis son espace (onglet « Absences » des Tâches).
export type AnnouncedAbsence = ConvocationToSend & {
  absenceAnnouncedAt: string
  absenceNote: string | null
  absenceHandledAt: string | null
}

export type NotificationType =
  | 'MENTION'
  | 'REMINDER'
  | 'PATIENT_ADDED'
  | 'APPOINTMENT_MOVED'
  | 'APPOINTMENT_CANCELLED'
  | 'ABSENT'
  | 'ABSENCE_ANNOUNCED'
  | 'DIAGNOSTIC_DUE'
  | 'PATHWAY_END'
  | 'SLOT_ALMOST_FULL'
  | 'TASK_DUE'
  | 'PLANNING_CHANGED'

// Payload MENTION fige depuis l'etape 1 ; les autres types se lisent via `notificationTypes.tsx`.
export type MentionPayload = {
  taskId: string
  authorId: string | null
  text: string
}

export type Notification = {
  id: string
  type: NotificationType
  payload: Record<string, unknown>
  readAt: string | null
  createdAt: string
}

export type CreateTaskInput = {
  text: string
  assigneeIds: string[]
  soignantIds: string[]
  patientId?: string
  dueDate?: string
}
