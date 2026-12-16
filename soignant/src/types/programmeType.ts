// Miroir de back/src/main/utils/programme-type.ts (format etepea-programme, MDS-45).
export type EtapeProgramme = {
  offsetDays: number
  startTime: string
  endTime: string
  isIndividual: boolean
  capacity?: number | null
  thematique?: string | null
  description?: string | null
}

export type ProgrammeType = {
  format: 'etepea-programme'
  version: number
  name: string
  description?: string | null
  parcours: {
    name: string
    color: string
    mainTag: string
    secondaryTags: string[]
    etapes: EtapeProgramme[]
  }[]
  thematiques: { name: string }[]
  competences: { label: string }[]
}

export type ProgrammeBibliotheque = ProgrammeType & { id: string }
