import type { IocContainer } from '../../../types/application/ioc'
import type { PatientWithAppointmentsDomain } from '../../../types/domain/patient.domain.interface'
import type {
  PatientCreateEntityRepo,
  PatientEntityRepo,
  PatientExportFilters,
  PatientForExportEntityRepo,
  PatientIdentitySearchFilters,
  PatientIdentitySearchRepoResult,
  PatientPathwayEntityRepo,
  PatientRepositoryInterface,
  PatientUpdateEntityRepo,
  PatientWithTagsEntityRepo,
} from '../../../types/infra/orm/repositories/patient.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
// `escapeLikePattern` vivait en tete de ce fichier ; extrait pour servir aussi le filtre
// « compte » de la lecture plateforme des deux journaux.
import { escapeLikePattern } from '../../../utils/like-pattern'
import { countOverlaps } from '../../../utils/planning-conflicts'
import { asValues } from '../../../utils/service-field-types'
import type { PostgresPrismaClient } from '../postgres-client'

type AppointmentPatientWithMainTag = {
  appointment: {
    slot: {
      pathway: {
        id: string
        startDate: Date
        template: { mainTag: string; color: string } | null
      } | null
    } | null
  } | null
}

// Exporté pour rester la seule source de cette limite.
export const IDENTITY_SEARCH_LIMIT = 20

// Tags principaux distincts des parcours du patient, dans l'ordre de getPathwaysForPatient,
// avec la couleur du parcours le mieux classé qui porte le tag.
export const orderedMainTags = (
  appointmentPatients: AppointmentPatientWithMainTag[],
  pathwayPriorities: { pathwayID: string; priority: number }[],
): { mainTag: string; color: string }[] => {
  const priorityOf = new Map(
    pathwayPriorities.map((p) => [p.pathwayID, p.priority]),
  )
  const pathways = appointmentPatients.flatMap((ap) => {
    const pathway = ap.appointment?.slot?.pathway
    return pathway?.template ? [pathway] : []
  })
  pathways.sort((a, b) => {
    const ap = priorityOf.get(a.id) ?? Number.POSITIVE_INFINITY
    const bp = priorityOf.get(b.id) ?? Number.POSITIVE_INFINITY
    return ap - bp || a.startDate.getTime() - b.startDate.getTime()
  })
  const byTag = new Map<string, { mainTag: string; color: string }>()
  for (const { template } of pathways) {
    if (template && !byTag.has(template.mainTag)) {
      byTag.set(template.mainTag, template)
    }
  }
  return [...byTag.values()]
}

class PatientRepository implements PatientRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly errorHandler: ErrorHandlerInterface
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, errorHandler, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.errorHandler = errorHandler
    this.tenantContext = tenantContext
  }

  private get establishmentScope() {
    return this.tenantContext.establishmentScope()
  }

  // Le patient est un modèle d'établissement, mais plusieurs de ses méthodes
  // interrogent des modèles de service (parcours, rendez-vous, priorités) :
  // `scope` fournit le filtre service + établissement pour ces requêtes-là.
  private get scope() {
    return this.tenantContext.scope()
  }

  // Filtre de service de `findAllWithTags` ci-dessous : enumerer les patients d'un service
  // ne doit jamais rendre ceux d'un autre.
  findAll(): Promise<PatientEntityRepo[]> {
    return this.prisma.patient.findMany({
      where: {
        ...this.establishmentScope,
        serviceFiles: { some: { serviceId: this.scope.serviceId } },
      },
    })
  }

  async findAllWithTags(): Promise<PatientWithTagsEntityRepo[]> {
    const now = new Date()
    const patients = await this.prisma.patient.findMany({
      // Seulement les patients suivis par le service courant ; `include.serviceFiles` garde son propre
      // filtre pour ne ramener que ce sous-dossier.
      where: {
        ...this.establishmentScope,
        serviceFiles: { some: { serviceId: this.scope.serviceId } },
      },
      include: {
        appointmentPatients: {
          where: { serviceId: this.scope.serviceId },
          select: {
            appointment: {
              select: {
                id: true,
                startDate: true,
                endDate: true,
                subThematic: { select: { name: true } },
                slot: {
                  select: {
                    archivedAt: true,
                    thematic: { select: { name: true } },
                    location: { select: { name: true } },
                    color: true,
                    pathway: {
                      select: {
                        id: true,
                        startDate: true,
                        template: { select: { mainTag: true, color: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        // Lu via le sous-dossier du service, puis aplati (au plus un par service).
        pathwayPriorities: {
          where: { serviceId: this.scope.serviceId },
          select: { pathwayID: true, priority: true },
        },
        serviceFiles: {
          where: { serviceId: this.scope.serviceId },
          select: {
            enrollmentIssues: true,
            entryDate: true,
            exitDate: true,
            referringCaregiver: true,
            data: true,
            clinicalData: true,
          },
        },
      },
    })

    return patients.map(
      ({
        appointmentPatients,
        pathwayPriorities,
        serviceFiles,
        ...patient
      }) => {
        const tags = orderedMainTags(appointmentPatients, pathwayPriorities)
        const upcoming = appointmentPatients.flatMap(({ appointment }) =>
          appointment &&
          !appointment.slot?.archivedAt &&
          appointment.endDate > now
            ? [appointment]
            : [],
        )
        const next = upcoming
          .filter((a) => a.startDate > now)
          .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())[0]
        return {
          ...patient,
          appointmentConflicts: countOverlaps(upcoming),
          nextAppointment: next
            ? {
                id: next.id,
                startDate: next.startDate,
                thematic:
                  next.subThematic?.name ?? next.slot?.thematic?.name ?? null,
                location: next.slot?.location?.name ?? null,
                color:
                  next.slot?.pathway?.template?.color ??
                  next.slot?.color ??
                  null,
              }
            : null,
          pathwayTemplateTags: tags.map((t) => t.mainTag),
          pathwayTagColors: Object.fromEntries(
            tags.map((t) => [t.mainTag, t.color]),
          ),
          enrollmentIssues: serviceFiles.flatMap((f) => f.enrollmentIssues),
          entryDate: serviceFiles[0]?.entryDate ?? null,
          exitDate: serviceFiles[0]?.exitDate ?? null,
          referringCaregiver: serviceFiles[0]?.referringCaregiver ?? null,
          data: asValues(serviceFiles[0]?.data),
          clinicalData: asValues(serviceFiles[0]?.clinicalData),
        }
      },
    )
  }

  async findForExport(
    filters: PatientExportFilters,
  ): Promise<PatientForExportEntityRepo[]> {
    const { search, pathwayTemplateTags } = filters

    const patients = await this.prisma.patient.findMany({
      where: {
        ...this.establishmentScope,
        // Meme filtre de service que `findAll` : l'export est une enumeration de plus.
        serviceFiles: { some: { serviceId: this.scope.serviceId } },
        ...(search
          ? {
              OR: [
                { firstName: { contains: search, mode: 'insensitive' } },
                { lastName: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(pathwayTemplateTags?.length
          ? {
              appointmentPatients: {
                some: {
                  serviceId: this.scope.serviceId,
                  appointment: {
                    slot: {
                      pathway: {
                        template: { mainTag: { in: pathwayTemplateTags } },
                      },
                    },
                  },
                },
              },
            }
          : {}),
      },
      include: {
        appointmentPatients: {
          where: { serviceId: this.scope.serviceId },
          select: {
            appointment: {
              select: {
                slot: {
                  select: {
                    pathway: {
                      select: {
                        id: true,
                        startDate: true,
                        template: { select: { mainTag: true, color: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        // Sous-dossier du service courant, complet, pour l'export. `include` plutôt que `select` : un select
        // devrait énumérer toutes ses colonnes. `enrollmentIssues` est retiré après la requête.
        pathwayPriorities: {
          where: { serviceId: this.scope.serviceId },
          select: { pathwayID: true, priority: true },
        },
        serviceFiles: {
          where: { serviceId: this.scope.serviceId },
          include: { enrollmentIssues: true },
        },
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    })

    return patients.map(
      ({
        appointmentPatients,
        pathwayPriorities,
        serviceFiles,
        ...patient
      }) => {
        const [primaryServiceFile] = serviceFiles
        const serviceFile = primaryServiceFile
          ? (({ enrollmentIssues: _enrollmentIssuesOnServiceFile, ...rest }) =>
              rest)(primaryServiceFile)
          : null
        return {
          ...patient,
          pathwayTemplateTags: orderedMainTags(
            appointmentPatients,
            pathwayPriorities,
          ).map((t) => t.mainTag),
          serviceFile,
          enrollmentIssues: serviceFiles.flatMap((f) => f.enrollmentIssues),
        }
      },
    )
  }

  // Recherche d'identité avant création : `select` limité à l'identité, jamais le contact ni le suivi
  // (le schéma de réponse reste la vraie garantie). Portée établissement, sans `runAsSystem`.
  // `escapeLikePattern` : `%` et `_` sont des jokers de ILIKE, un `%` seul ramènerait tout.
  // `take` + 1 pour savoir s'il y en a davantage sans compter.
  async searchByIdentity(
    filters: PatientIdentitySearchFilters,
  ): Promise<PatientIdentitySearchRepoResult> {
    const { firstName, lastName, birthDate } = filters
    const matches = await this.prisma.patient.findMany({
      where: {
        ...this.establishmentScope,
        ...(firstName
          ? {
              firstName: {
                contains: escapeLikePattern(firstName),
                mode: 'insensitive',
              },
            }
          : {}),
        ...(lastName
          ? {
              lastName: {
                contains: escapeLikePattern(lastName),
                mode: 'insensitive',
              },
            }
          : {}),
        ...(birthDate ? { birthDate } : {}),
      },
      select: { id: true, firstName: true, lastName: true, birthDate: true },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: IDENTITY_SEARCH_LIMIT + 1,
    })
    const hasMore = matches.length > IDENTITY_SEARCH_LIMIT
    const page = hasMore ? matches.slice(0, IDENTITY_SEARCH_LIMIT) : matches
    // Sous-dossiers du seul service courant : dit « deja chez moi », jamais lequel des autres.
    const here = await this.prisma.patientServiceFile.findMany({
      where: { ...this.scope, patientId: { in: page.map((m) => m.id) } },
      select: { patientId: true },
    })
    const hereIds = new Set(here.map((f) => f.patientId))
    return {
      results: page.map((m) => ({ ...m, inCurrentService: hereIds.has(m.id) })),
      hasMore,
    }
  }

  async findByID(patientID: string): Promise<PatientWithAppointmentsDomain> {
    try {
      // Lu via le sous-dossier du service, puis aplati (au plus un par service).
      const { serviceFiles, ...patient } =
        await this.prisma.patient.findUniqueOrThrow({
          where: {
            id_establishmentId: { id: patientID, ...this.establishmentScope },
          },
          include: {
            appointmentPatients: {
              where: { serviceId: this.scope.serviceId },
              include: {
                appointment: true,
              },
            },
            serviceFiles: {
              where: { serviceId: this.scope.serviceId },
              select: { enrollmentIssues: true },
            },
          },
        })
      return {
        ...patient,
        enrollmentIssues: serviceFiles.flatMap((f) => f.enrollmentIssues),
      }
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Patient',
        error: err,
      })
    }
  }

  async create(
    patientCreateParams: PatientCreateEntityRepo,
  ): Promise<PatientEntityRepo> {
    try {
      return await this.prisma.patient.create({
        data: { ...patientCreateParams, ...this.establishmentScope },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Patient',
        error: err,
      })
    }
  }

  async update(
    patientID: string,
    patientUpdateParams: PatientUpdateEntityRepo,
  ): Promise<PatientEntityRepo> {
    try {
      return await this.prisma.patient.update({
        where: {
          id_establishmentId: { id: patientID, ...this.establishmentScope },
        },
        data: patientUpdateParams,
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Patient',
        error: err,
      })
    }
  }

  async delete(patientID: string): Promise<PatientEntityRepo> {
    try {
      return await this.prisma.patient.delete({
        where: {
          id_establishmentId: { id: patientID, ...this.establishmentScope },
        },
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Patient',
        error: err,
      })
    }
  }

  async getPathwaysForPatient(
    patientID: string,
  ): Promise<PatientPathwayEntityRepo[]> {
    try {
      const pathways = await this.prisma.pathway.findMany({
        where: {
          ...this.scope,
          slots: {
            some: {
              appointments: {
                some: {
                  appointmentPatients: { some: { patientId: patientID } },
                },
              },
            },
          },
        },
        include: {
          template: {
            select: { id: true, name: true, color: true, mainTag: true },
          },
          patientPriorities: {
            where: { patientID, serviceId: this.scope.serviceId },
            select: { priority: true },
          },
        },
      })

      const result: PatientPathwayEntityRepo[] = pathways.map((p) => ({
        pathwayID: p.id,
        templateID: p.template?.id ?? null,
        templateName: p.template?.name ?? null,
        templateColor: p.template?.color ?? null,
        templateMainTag: p.template?.mainTag ?? null,
        startDate: p.startDate,
        priority: p.patientPriorities[0]?.priority ?? null,
      }))

      result.sort((a, b) => {
        const ap = a.priority ?? Number.POSITIVE_INFINITY
        const bp = b.priority ?? Number.POSITIVE_INFINITY
        if (ap !== bp) {
          return ap - bp
        }
        return a.startDate.getTime() - b.startDate.getTime()
      })

      return result
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Pathway',
        error: err,
      })
    }
  }

  async setPathwayPriorities(
    patientID: string,
    orderedPathwayIDs: string[],
  ): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.patientPathwayPriority.deleteMany({
          where: { patientID, ...this.scope },
        })
        if (orderedPathwayIDs.length === 0) {
          return
        }
        await tx.patientPathwayPriority.createMany({
          data: orderedPathwayIDs.map((pathwayID, index) => ({
            patientID,
            pathwayID,
            priority: index,
            ...this.scope,
          })),
        })
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'PatientPathwayPriority',
        error: err,
      })
    }
  }

  async countAppointmentsInPathway(
    patientID: string,
    pathwayID: string,
  ): Promise<number> {
    try {
      const count = await this.prisma.appointmentPatient.count({
        where: {
          ...this.scope,
          patientId: patientID,
          appointment: {
            slot: {
              pathwayID: pathwayID,
            },
          },
        },
      })
      return count
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Patient',
        error: err,
      })
    }
  }

  async removeFromPathway(
    patientID: string,
    pathwayID: string,
  ): Promise<{ deletedAppointments: number; removedFromGroup: number }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const appointmentPatients = await tx.appointmentPatient.findMany({
          where: {
            ...this.scope,
            patientId: patientID,
            appointment: {
              slot: {
                pathwayID: pathwayID,
              },
            },
          },
          include: {
            appointment: {
              include: {
                appointmentPatients: true,
              },
            },
          },
        })

        if (appointmentPatients.length === 0) {
          return { deletedAppointments: 0, removedFromGroup: 0 }
        }

        let deletedAppointments = 0
        let removedFromGroup = 0

        for (const ap of appointmentPatients) {
          const isOnlyPatient = ap.appointment.appointmentPatients.length <= 1

          await tx.appointmentPatient.delete({
            where: {
              id_serviceId: { id: ap.id, serviceId: this.scope.serviceId },
            },
          })

          if (isOnlyPatient) {
            await tx.appointment.delete({
              where: {
                id_serviceId: {
                  id: ap.appointment.id,
                  serviceId: this.scope.serviceId,
                },
              },
            })
            deletedAppointments++
          } else {
            removedFromGroup++
          }
        }

        return { deletedAppointments, removedFromGroup }
      })
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Patient',
        error: err,
      })
    }
  }
}

export { PatientRepository }
