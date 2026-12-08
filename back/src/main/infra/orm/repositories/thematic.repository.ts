import Boom from '@hapi/boom'

import {
  Prisma,
  type Soignant,
  type Thematic,
} from '../../../../generated/client'
import type { IocContainer } from '../../../types/application/ioc'
import type {
  ThematicCreateEntityRepo,
  ThematicRepositoryInterface,
  ThematicUpdateEntityRepo,
  ThematicWithSoignantsEntityRepo,
} from '../../../types/infra/orm/repositories/thematic.repository.interface'
import type { ErrorHandlerInterface } from '../../../types/utils/error-handler'
import type { TenantContextInterface } from '../../../types/utils/tenant-context'
import { phraseDesReferences } from '../../../utils/references-referentiel'
import PrismaErrorCodes from '../error-codes-prisma'
import type { PostgresPrismaClient } from '../postgres-client'

// Les soignants d'une thematique passent par la table de liaison
// SoignantThematic : ce repository l'aplatit systematiquement pour que
// domaines, schemas de reponse et front n'aient jamais a savoir qu'elle
// existe.
const withSoignants = {
  include: { soignantLinks: { include: { soignant: true } } },
} as const

type ThematicRow = Thematic & { soignantLinks: { soignant: Soignant }[] }

const flatten = ({
  soignantLinks,
  ...thematic
}: ThematicRow): ThematicWithSoignantsEntityRepo => ({
  ...thematic,
  soignants: soignantLinks.map((link) => link.soignant),
})

class ThematicRepository implements ThematicRepositoryInterface {
  private readonly prisma: PostgresPrismaClient
  private readonly errorHandler: ErrorHandlerInterface
  private readonly tenantContext: TenantContextInterface

  constructor({ postgresOrm, errorHandler, tenantContext }: IocContainer) {
    this.prisma = postgresOrm.prisma
    this.errorHandler = errorHandler
    this.tenantContext = tenantContext
  }

  private get scope() {
    return this.tenantContext.scope()
  }

  async findAll(archived = false): Promise<ThematicWithSoignantsEntityRepo[]> {
    const rows = await this.prisma.thematic.findMany({
      where: { ...this.scope, archivedAt: archived ? { not: null } : null },
      ...withSoignants,
    })
    return rows.map(flatten)
  }

  // Ne filtre pas les archivees, volontairement : les domaines rendez-vous,
  // modele de creneau et parcours s'en servent pour valider la cible d'un
  // `thematicId`. Filtrer ici casserait le simple reenregistrement d'un
  // rendez-vous qui porte deja une thematique archivee.
  async findByID(thematicID: string): Promise<ThematicWithSoignantsEntityRepo> {
    try {
      const row = await this.prisma.thematic.findUniqueOrThrow({
        where: {
          id_serviceId: { id: thematicID, serviceId: this.scope.serviceId },
        },
        ...withSoignants,
      })
      return flatten(row)
    } catch (err) {
      throw this.errorHandler.boomErrorFromPrismaError({
        entityName: 'Thematic',
        error: err,
      })
    }
  }

  private links(soignantIDs: string[]) {
    return soignantIDs.map((soignantId) => ({
      soignantId,
      establishmentId: this.scope.establishmentId,
    }))
  }

  private subLinks(subThematicIDs: string[]) {
    return subThematicIDs.map((subThematicId) => ({
      subThematicId,
      establishmentId: this.scope.establishmentId,
    }))
  }

  // Le nom est unique par service, supprimees comprises : sans le dire, l'utilisateur ne sait pas quoi faire.
  private async nomDejaPris(err: unknown, name?: string): Promise<never> {
    if (
      name !== undefined &&
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === PrismaErrorCodes.OPERATION_FAILED_ON_UNIQUE_CONSTRAINT
    ) {
      const existante = await this.prisma.thematic.findFirst({
        where: { ...this.scope, name },
        select: { archivedAt: true },
      })
      throw Boom.conflict(
        existante?.archivedAt
          ? `Une thématique supprimée s'appelle déjà « ${name} » : restaurez-la depuis « Supprimées ».`
          : `Une thématique s'appelle déjà « ${name} ».`,
      )
    }
    throw this.errorHandler.boomErrorFromPrismaError({
      entityName: 'Thematic',
      error: err,
    })
  }

  async create(
    thematicCreateParams: ThematicCreateEntityRepo,
  ): Promise<ThematicWithSoignantsEntityRepo> {
    try {
      const row = await this.prisma.thematic.create({
        data: {
          name: thematicCreateParams.name,
          duration: thematicCreateParams.duration,
          pdfNotice: thematicCreateParams.pdfNotice,
          internal: thematicCreateParams.internal,
          role: thematicCreateParams.role,
          ...this.scope,
          soignantLinks: {
            create: this.links(thematicCreateParams.soignantIDs),
          },
          subThematicLinks: {
            create: this.subLinks(thematicCreateParams.subThematicIDs ?? []),
          },
        },
        ...withSoignants,
      })
      return flatten(row)
    } catch (err) {
      return this.nomDejaPris(err, thematicCreateParams.name)
    }
  }

  async update(
    thematicID: string,
    thematicUpdateParams: ThematicUpdateEntityRepo,
  ): Promise<ThematicWithSoignantsEntityRepo> {
    try {
      const row = await this.prisma.thematic.update({
        where: {
          id_serviceId: { id: thematicID, serviceId: this.scope.serviceId },
        },
        data: {
          name: thematicUpdateParams.name,
          duration: thematicUpdateParams.duration,
          pdfNotice: thematicUpdateParams.pdfNotice,
          internal: thematicUpdateParams.internal,
          role: thematicUpdateParams.role,
          ...(thematicUpdateParams.archived !== undefined && {
            archivedAt: thematicUpdateParams.archived ? new Date() : null,
          }),
          ...(thematicUpdateParams.soignantIDs && {
            soignantLinks: {
              deleteMany: {},
              create: this.links(thematicUpdateParams.soignantIDs),
            },
          }),
          ...(thematicUpdateParams.subThematicIDs && {
            subThematicLinks: {
              deleteMany: {},
              create: this.subLinks(thematicUpdateParams.subThematicIDs),
            },
          }),
        },
        ...withSoignants,
      })
      return flatten(row)
    } catch (err) {
      return this.nomDejaPris(err, thematicUpdateParams.name)
    }
  }
  // Suppression DEFINITIVE, reservee aux lignes deja archivees. Le refus de
  // fond vient de la base (`onDelete: Restrict`) ; ce comptage ne sert qu'a
  // dire en francais ce qui bloque, avant d'aller buter dessus.
  async deleteForever(thematicID: string): Promise<void> {
    const [etapes, creneaux] = await Promise.all([
      this.prisma.slotTemplate.count({
        where: { thematicId: thematicID, ...this.scope },
      }),
      this.prisma.slot.count({
        where: { thematicId: thematicID, ...this.scope },
      }),
    ])
    const bloquant = phraseDesReferences([
      {
        count: etapes,
        singulier: 'créneau modèle',
        pluriel: 'créneaux modèles',
      },
      { count: creneaux, singulier: 'créneau', pluriel: 'créneaux' },
    ])
    if (bloquant) {
      throw Boom.conflict(
        `Suppression impossible : encore utilisé par ${bloquant}.`,
      )
    }
    // `deleteMany` et non `delete` : c'est le seul moyen d'exiger
    // `archivedAt` non nul dans le meme ordre, sans lecture prealable.
    const { count } = await this.prisma.thematic.deleteMany({
      where: { id: thematicID, ...this.scope, archivedAt: { not: null } },
    })
    if (count === 0) {
      throw Boom.notFound(`Thematic introuvable ou non archivé`)
    }
  }
}

export { ThematicRepository }
