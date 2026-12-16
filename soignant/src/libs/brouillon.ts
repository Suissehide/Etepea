import type { Pathway } from '../types/pathway.ts'
import type { PathwayTemplate } from '../types/pathwayTemplate.ts'
import type { Slot } from '../types/slot.ts'

/**
 * Un parcours théorique en brouillon, et tous ses parcours placés, ne se
 * voient que dans Planning (calendrier et Timeline). Les requêtes les
 * retirent par défaut ; Planning les demande avec `{ brouillons: true }`.
 * Fonctions de module : `select` de TanStack Query garde ainsi son résultat
 * entre deux rendus.
 */
export type OptionsBrouillons = { brouillons?: boolean }

export const estBrouillon = (template?: { draft?: boolean } | null) =>
  template?.draft === true

export const creneauEnBrouillon = (slot: Pick<Slot, 'pathway'>) =>
  estBrouillon(slot.pathway?.template)

export const sansParcoursBrouillons = (templates: PathwayTemplate[]) =>
  templates.filter((template) => !estBrouillon(template))

export const sansPlacesBrouillons = (pathways: Pathway[]) =>
  pathways.filter((pathway) => !estBrouillon(pathway.template))

export const sansCreneauxBrouillons = (slots: Slot[]) =>
  slots.filter((slot) => !creneauEnBrouillon(slot))
