import Boom from '@hapi/boom'

import type { IocContainer } from '../types/application/ioc'
import type { CompetenceDomainInterface } from '../types/domain/competence.domain.interface'
import type {
  PathwayTemplateCreateEntityDomain,
  PathwayTemplateDomainInterface,
  PathwayTemplateEntityDomain,
  PathwayTemplateUpdateEntityDomain,
  PathwayTemplateWithSlotTemplatesDomain,
} from '../types/domain/pathwayTemplate.domain.interface'
import type { PathwayTemplateRepositoryInterface } from '../types/infra/orm/repositories/pathwayTemplate.repository.interface'
import type { SlotTemplateRepositoryInterface } from '../types/infra/orm/repositories/slotTemplate.repository.interface'
import type { ThematicRepositoryInterface } from '../types/infra/orm/repositories/thematic.repository.interface'
import {
  cleDeNom,
  depuisHeure,
  PROGRAMME_FORMAT,
  type ProgrammeType,
  versHeure,
} from '../utils/programme-type'
import { BIBLIOTHEQUE_PROGRAMMES } from '../utils/programmes-types/bibliotheque'

class PathwayTemplateDomain implements PathwayTemplateDomainInterface {
  private readonly pathwayTemplateRepository: PathwayTemplateRepositoryInterface
  private readonly slotTemplateRepository: SlotTemplateRepositoryInterface
  private readonly thematicRepository: ThematicRepositoryInterface
  private readonly competenceDomain: CompetenceDomainInterface

  constructor({
    pathwayTemplateRepository,
    slotTemplateRepository,
    thematicRepository,
    competenceDomain,
  }: IocContainer) {
    this.pathwayTemplateRepository = pathwayTemplateRepository
    this.slotTemplateRepository = slotTemplateRepository
    this.thematicRepository = thematicRepository
    this.competenceDomain = competenceDomain
  }

  findAll(): Promise<PathwayTemplateEntityDomain[]> {
    return this.pathwayTemplateRepository.findAll()
  }

  findByID(
    pathwayTemplateID: string,
  ): Promise<PathwayTemplateWithSlotTemplatesDomain> {
    return this.pathwayTemplateRepository.findByID(pathwayTemplateID)
  }

  async create(
    pathwayTemplateCreateParams: PathwayTemplateCreateEntityDomain,
  ): Promise<PathwayTemplateEntityDomain> {
    await this.assertPrerequisites(
      undefined,
      pathwayTemplateCreateParams.prerequisiteIDs,
    )
    // Un nouveau parcours naît en brouillon : visible seulement dans Planning.
    return this.pathwayTemplateRepository.create({
      ...pathwayTemplateCreateParams,
      draft: true,
    })
  }

  // Publier rend le parcours, et tous ses parcours placés, visibles partout ; le repasser en brouillon les masque.
  setDraft(
    pathwayTemplateID: string,
    draft: boolean,
  ): Promise<PathwayTemplateWithSlotTemplatesDomain> {
    return this.pathwayTemplateRepository.update(pathwayTemplateID, {
      draft,
      publishedAt: draft ? null : new Date(),
    })
  }

  // Prérequis connus du service, et jamais de dépendance circulaire.
  private async assertPrerequisites(
    templateID: string | undefined,
    prerequisiteIDs: string[] | undefined,
  ): Promise<void> {
    if (!prerequisiteIDs?.length) {
      return
    }
    const all = await this.pathwayTemplateRepository.findAll()
    const prerequisitesOf = new Map(all.map((t) => [t.id, t.prerequisiteIDs]))
    if (prerequisiteIDs.some((id) => !prerequisitesOf.has(id))) {
      throw Boom.badRequest('Parcours prérequis inconnu')
    }
    const seen = new Set<string>()
    const stack = [...prerequisiteIDs]
    while (stack.length > 0) {
      const id = stack.pop() as string
      if (id === templateID) {
        throw Boom.badRequest(
          'Un parcours ne peut pas dépendre de lui-même, même indirectement',
        )
      }
      if (!seen.has(id)) {
        seen.add(id)
        stack.push(...(prerequisitesOf.get(id) ?? []))
      }
    }
  }

  async update(
    pathwayTemplateID: string,
    pathwayTemplateUpdateParams: PathwayTemplateUpdateEntityDomain,
  ): Promise<PathwayTemplateEntityDomain> {
    const current =
      await this.pathwayTemplateRepository.findByID(pathwayTemplateID)
    if (!current) {
      throw new Error('PathwayTemplate not found')
    }
    await this.assertPrerequisites(
      pathwayTemplateID,
      pathwayTemplateUpdateParams.prerequisiteIDs,
    )

    const updated = this.pathwayTemplateRepository.update(
      pathwayTemplateID,
      pathwayTemplateUpdateParams,
    )

    if (
      pathwayTemplateUpdateParams.color &&
      pathwayTemplateUpdateParams.color !== current.color &&
      current.slotTemplates.length > 0
    ) {
      await this.slotTemplateRepository.updateMany(
        current.slotTemplates.map((st) => st.id),
        { color: pathwayTemplateUpdateParams.color },
      )
    }

    return updated
  }

  delete(pathwayTemplateID: string): Promise<PathwayTemplateEntityDomain> {
    return this.pathwayTemplateRepository.delete(pathwayTemplateID)
  }

  reorder(orderedIds: string[]): Promise<void> {
    return this.pathwayTemplateRepository.reorder(orderedIds)
  }

  duplicate(
    pathwayTemplateID: string,
  ): Promise<PathwayTemplateWithSlotTemplatesDomain> {
    return this.pathwayTemplateRepository.duplicate(pathwayTemplateID)
  }

  library(): (ProgrammeType & { id: string })[] {
    return Object.entries(BIBLIOTHEQUE_PROGRAMMES).map(([id, p]) => ({
      id,
      ...p,
    }))
  }

  importFromLibrary(
    id: string,
  ): Promise<PathwayTemplateWithSlotTemplatesDomain[]> {
    const programme = BIBLIOTHEQUE_PROGRAMMES[id]
    if (!programme) {
      throw Boom.notFound('Programme type introuvable')
    }
    return this.importProgramme(programme)
  }

  // Ni soignant, ni salle, ni patient : seulement ce qu'un autre service peut reprendre tel quel.
  async exportProgramme(pathwayTemplateID: string): Promise<ProgrammeType> {
    const t = await this.pathwayTemplateRepository.findByID(pathwayTemplateID)
    const utilisees = new Set(t.slotTemplates.map((st) => st.thematicId))
    const thematics = new Map(
      [
        ...(await this.thematicRepository.findAll(false)),
        ...(await this.thematicRepository.findAll(true)),
      ]
        .filter((th) => utilisees.has(th.id))
        .map((th) => [th.id, th]),
    )
    const competences = (await this.competenceDomain.findAll(false)).filter(
      (c) => c.thematicIds.some((id) => thematics.has(id)),
    )
    return {
      format: PROGRAMME_FORMAT,
      version: 1,
      name: t.name,
      description: null,
      parcours: [
        {
          name: t.name,
          color: t.color,
          mainTag: t.mainTag,
          secondaryTags: t.secondaryTags,
          transmissionNotesRequired: t.transmissionNotesRequired,
          firstAppointmentOnly: t.firstAppointmentOnly,
          optional: t.optional,
          etapes: t.slotTemplates
            .map((st) => ({
              offsetDays: st.offsetDays,
              startTime: versHeure(st.startTime),
              endTime: versHeure(st.endTime),
              isIndividual: st.isIndividual,
              capacity: st.capacity,
              thematique: thematics.get(st.thematicId ?? '')?.name ?? null,
              description: st.description,
            }))
            .sort(
              (a, b) =>
                a.offsetDays - b.offsetDays ||
                a.startTime.localeCompare(b.startTime),
            ),
        },
      ],
      thematiques: [...thematics.values()].map((th) => ({
        name: th.name,
        duration: th.duration,
        pdfNotice: th.pdfNotice,
        role: th.role,
      })),
      competences: competences.map((c) => ({
        label: c.label,
        dimension: c.dimension as 'auto_soins' | 'adaptation',
        thematiques: c.thematicIds.flatMap((id) => {
          const name = thematics.get(id)?.name
          return name ? [name] : []
        }),
      })),
    }
  }

  // Thématiques et compétences rapprochées par nom (casse ignorée) : celles du service sont gardées,
  // une supprimée est restaurée, les autres sont créées. Les parcours naissent en brouillon.
  // ponytail: pas de transaction, un échec au milieu laisse les thématiques déjà créées (réutilisées au nouvel essai).
  async importProgramme(
    programme: ProgrammeType,
  ): Promise<PathwayTemplateWithSlotTemplatesDomain[]> {
    const thematicIds = await this.thematiquesDuProgramme(programme)
    const idDe = (nom: string | null | undefined) =>
      nom ? (thematicIds.get(cleDeNom(nom)) ?? null) : null

    const competences = [
      ...(await this.competenceDomain.findAll(false)),
      ...(await this.competenceDomain.findAll(true)),
    ]
    const labels = new Map(competences.map((c) => [cleDeNom(c.label), c]))
    for (const c of programme.competences) {
      const existante = labels.get(cleDeNom(c.label))
      if (existante?.archivedAt) {
        await this.competenceDomain.update(existante.id, { archived: false })
      } else if (!existante) {
        await this.competenceDomain.create({
          label: c.label,
          dimension: c.dimension,
          thematicIds: c.thematiques.flatMap((n) => idDe(n) ?? []),
        })
      }
    }

    const displayOrder = (await this.pathwayTemplateRepository.findAll()).length
    const crees: PathwayTemplateWithSlotTemplatesDomain[] = []
    for (const [i, p] of programme.parcours.entries()) {
      const { etapes, ...parcours } = p
      crees.push(
        await this.pathwayTemplateRepository.create({
          ...parcours,
          draft: true,
          displayOrder: displayOrder + i,
          newSlotTemplates: etapes.map((e) => ({
            offsetDays: e.offsetDays,
            startTime: depuisHeure(e.startTime),
            endTime: depuisHeure(e.endTime),
            isIndividual: e.isIndividual,
            capacity: e.isIndividual ? null : (e.capacity ?? null),
            thematicId: idDe(e.thematique),
            description: e.description ?? null,
            color: p.color,
          })),
        }),
      )
    }
    return crees
  }

  private async thematiquesDuProgramme(
    programme: ProgrammeType,
  ): Promise<Map<string, string>> {
    const service = [
      ...(await this.thematicRepository.findAll(false)),
      ...(await this.thematicRepository.findAll(true)),
    ]
    const ids = new Map(service.map((t) => [cleDeNom(t.name), t.id]))
    const archivees = new Set(
      service.filter((t) => t.archivedAt).map((t) => t.id),
    )
    const declarees = new Map(
      programme.thematiques.map((t) => [cleDeNom(t.name), t]),
    )
    const noms = new Map<string, string>()
    for (const nom of [
      ...programme.thematiques.map((t) => t.name),
      ...programme.parcours.flatMap((p) =>
        p.etapes.flatMap((e) => e.thematique ?? []),
      ),
    ]) {
      noms.set(cleDeNom(nom), nom)
    }
    for (const [cle, nom] of noms) {
      const id = ids.get(cle)
      if (id && archivees.has(id)) {
        await this.thematicRepository.update(id, { archived: false })
      } else if (!id) {
        const t = declarees.get(cle)
        const creee = await this.thematicRepository.create({
          name: nom,
          duration: t?.duration ?? null,
          pdfNotice: t?.pdfNotice ?? null,
          role: t?.role ?? null,
          soignantIDs: [],
        })
        ids.set(cle, creee.id)
      }
    }
    return ids
  }
}

export { PathwayTemplateDomain }
