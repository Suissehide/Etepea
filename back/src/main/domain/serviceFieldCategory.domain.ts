import Boom from '@hapi/boom'

import type { IocContainer } from '../types/application/ioc'
import type {
  ServiceFieldCategoryDomainInterface,
  ServiceFieldCategoryEntityDomain,
  ServiceFieldCategoryUpdateEntityDomain,
} from '../types/domain/serviceFieldCategory.domain.interface'
import type { ServiceFieldRepositoryInterface } from '../types/infra/orm/repositories/serviceField.repository.interface'
import type {
  BuiltInUpdate,
  ServiceFieldCategoryRepositoryInterface,
} from '../types/infra/orm/repositories/serviceFieldCategory.repository.interface'
import {
  builtInFullWidthOf,
  builtInOrderOf,
  nextFieldOrder,
  REQUIRED_BUILT_IN_FIELDS,
  sameIds,
} from '../utils/service-field-types'

const without = <T>(map: Record<string, T>, key: string) =>
  Object.fromEntries(Object.entries(map).filter(([k]) => k !== key))

class ServiceFieldCategoryDomain
  implements ServiceFieldCategoryDomainInterface
{
  private readonly serviceFieldCategoryRepository: ServiceFieldCategoryRepositoryInterface
  private readonly serviceFieldRepository: ServiceFieldRepositoryInterface

  constructor({
    serviceFieldCategoryRepository,
    serviceFieldRepository,
  }: IocContainer) {
    this.serviceFieldCategoryRepository = serviceFieldCategoryRepository
    this.serviceFieldRepository = serviceFieldRepository
  }

  async findAll(): Promise<ServiceFieldCategoryEntityDomain[]> {
    await this.serviceFieldCategoryRepository.ensureDefaults()
    return this.serviceFieldCategoryRepository.findAll()
  }

  async create(label: string): Promise<ServiceFieldCategoryEntityDomain> {
    await this.serviceFieldCategoryRepository.ensureDefaults()
    const existing = await this.serviceFieldCategoryRepository.findAll()
    return this.serviceFieldCategoryRepository.create({
      label,
      order: existing.length,
    })
  }

  async update(
    categoryID: string,
    params: ServiceFieldCategoryUpdateEntityDomain,
  ): Promise<ServiceFieldCategoryEntityDomain> {
    if (params.archived === true) {
      const category =
        await this.serviceFieldCategoryRepository.findByID(categoryID)
      if (category.dateField !== null || category.builtIn !== null) {
        throw Boom.badRequest(
          'Cette catégorie est fixe et ne peut pas être supprimée.',
        )
      }
      const fields = await this.serviceFieldRepository.findAll()
      const hasActiveField =
        Object.keys(builtInOrderOf(category)).length > 0 ||
        fields.some((f) => f.categoryId === categoryID && f.archivedAt === null)
      if (hasActiveField) {
        throw Boom.badRequest("Déplacez ou supprimez d'abord ses champs")
      }
    }
    return this.serviceFieldCategoryRepository.update(categoryID, {
      label: params.label,
      ...(params.archived !== undefined && {
        archivedAt: params.archived ? new Date() : null,
      }),
    })
  }

  // Range un champ natif en fin de l'onglet cible ; `null` le retire de la fiche (sa valeur reste en base).
  async moveBuiltInField(
    key: string,
    categoryId: string | null,
  ): Promise<void> {
    if (categoryId === null && REQUIRED_BUILT_IN_FIELDS.has(key)) {
      throw Boom.badRequest(
        'Ce champ est obligatoire : il se déplace, mais ne se supprime pas.',
      )
    }
    const [categories, fields] = await Promise.all([
      this.serviceFieldCategoryRepository.findAll(),
      this.serviceFieldRepository.findAll(),
    ])
    const target =
      categoryId === null
        ? null
        : categories.find((c) => c.id === categoryId && c.archivedAt === null)
    if (categoryId !== null && !target) {
      throw Boom.badRequest(
        "Catégorie cible introuvable, supprimée ou d'un autre service.",
      )
    }
    if (target && key in builtInOrderOf(target)) {
      return
    }
    const source = categories.find((c) => key in builtInOrderOf(c))
    const width = source && builtInFullWidthOf(source)[key]
    const updates: BuiltInUpdate[] = source
      ? [
          {
            id: source.id,
            builtInOrder: without(builtInOrderOf(source), key),
            builtInFullWidth: without(builtInFullWidthOf(source), key),
          },
        ]
      : []
    if (target) {
      updates.push({
        id: target.id,
        builtInOrder: {
          ...builtInOrderOf(target),
          [key]: nextFieldOrder(target, fields),
        },
        // La largeur suit le champ d'un onglet à l'autre.
        ...(width !== undefined && {
          builtInFullWidth: { ...builtInFullWidthOf(target), [key]: width },
        }),
      })
    }
    await this.serviceFieldCategoryRepository.updateBuiltInOrders(updates)
  }

  async setBuiltInFieldWidth(
    key: string,
    fullWidth: boolean | null,
  ): Promise<void> {
    const categories = await this.serviceFieldCategoryRepository.findAll()
    const category = categories.find((c) => key in builtInOrderOf(c))
    if (!category) {
      throw Boom.badRequest("Ce champ n'est pas sur la fiche.")
    }
    const widths = without(builtInFullWidthOf(category), key)
    await this.serviceFieldCategoryRepository.updateBuiltInOrders([
      {
        id: category.id,
        builtInFullWidth:
          fullWidth === null ? widths : { ...widths, [key]: fullWidth },
      },
    ])
  }

  async reorder(ids: string[]): Promise<void> {
    const categories = await this.serviceFieldCategoryRepository.findAll()
    if (
      !sameIds(
        categories.map((c) => c.id),
        ids,
      )
    ) {
      throw Boom.badRequest(
        'La liste ne correspond pas exactement aux catégories de ce service.',
      )
    }
    await this.serviceFieldCategoryRepository.reorder(ids)
  }
}

export { ServiceFieldCategoryDomain }
