import type { Prisma } from '../../../../generated/client'

// Ordre stable : sans tri, Postgres renvoie en dernier la ligne qu'on vient de modifier.
const byPatientName: Prisma.AppointmentPatientOrderByWithRelationInput[] = [
  { patient: { lastName: 'asc' } },
  { patient: { firstName: 'asc' } },
  { id: 'asc' },
]

export const appointmentPatientsInclude = {
  include: { patient: true },
  orderBy: byPatientName,
} as const
