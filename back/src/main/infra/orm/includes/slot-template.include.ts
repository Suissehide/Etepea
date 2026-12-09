import type {
  Location,
  PathwayTemplate,
  Slot,
  SlotTemplate,
  Soignant,
  Thematic,
} from '../../../../generated/client'

// Aplatit la table de liaison SlotTemplateSoignant pour que personne d'autre n'ait à la connaître.
export const soignantLinksInclude = {
  soignantLinks: { include: { soignant: true } },
} as const

// `template`, `location` et `thematic` : clés scalaires sans `serviceId`, sûres parce qu'à-un et
// validées à l'écriture. Si elles pouvaient être écrites sans validation, il faudrait les filtrer.
export const slotTemplateInclude = {
  ...soignantLinksInclude,
  template: true,
  location: true,
  thematic: true,
} as const

// Champs optionnels pour accepter un include partiel.
type SlotTemplateRow = SlotTemplate & {
  soignantLinks: { soignant: Soignant }[]
  template?: PathwayTemplate | null
  location?: Location | null
  thematic?: Thematic | null
}

export const flattenSlotTemplate = <T extends SlotTemplateRow>({
  soignantLinks,
  ...rest
}: T) => ({
  ...rest,
  soignants: soignantLinks.map((link) => link.soignant),
  // Absent quand la thématique n'est pas incluse : on ne sait pas, on ne dit rien.
  ...(rest.thematic !== undefined && {
    internal: rest.thematic?.internal ?? false,
  }),
})

// Un créneau posé porte ses réglages lui-même (SlotSoignant pour les soignants) : même
// aplatissement que pour une étape, et même raisonnement de sûreté pour `location`/`thematic`.
export const slotSettingsInclude = {
  ...soignantLinksInclude,
  location: true,
  thematic: true,
} as const

type SlotRow = Slot & {
  soignantLinks: { soignant: Soignant }[]
  location?: Location | null
  thematic?: Thematic | null
}

export const flattenSlot = <T extends SlotRow>({
  soignantLinks,
  ...rest
}: T) => ({
  ...rest,
  soignants: soignantLinks.map((link) => link.soignant),
  ...(rest.thematic !== undefined && {
    internal: rest.thematic?.internal ?? false,
  }),
})
