import { NO_SOIGNANT_KEY } from '../../../../constants/soignant.constant.ts'
import { useLocationQueries } from '../../../../queries/useLocation.ts'
import { usePathwayTemplateQueries } from '../../../../queries/usePathwayTemplate.ts'
import { useDashboardFilterStore } from '../../../../store/useDashboardFilterStore.ts'
import { useSoignantStore } from '../../../../store/useSoignantStore.ts'
import { NO_LOCATION_KEY } from '../locationFilter.tsx'
import { NO_PATHWAY_KEY } from '../pathwayFilter.tsx'

const excludedOf = (allIds: string[], selectedIds: string[]) =>
  new Set(allIds.filter((id) => !selectedIds.includes(id)))

/** Le filtre du Dashboard et de l'Agenda (soignants, parcours ou salles) devient le filtre de départ de l'export. */
export function useExportExclusions(selectedSoignantIDs: string[]) {
  const mode = useDashboardFilterStore((state) => state.mode)
  const selectedPathwayTemplateIDs = useDashboardFilterStore(
    (state) => state.selectedPathwayTemplateIDs,
  )
  const selectedLocationIDs = useDashboardFilterStore(
    (state) => state.selectedLocationIDs,
  )
  const soignants = useSoignantStore((state) => state.soignants)
  const { pathwayTemplates } = usePathwayTemplateQueries()
  const { locations } = useLocationQueries()

  if (mode === 'soignant' && selectedSoignantIDs.length > 0) {
    return {
      initialExcludedSoignantIds: excludedOf(
        [NO_SOIGNANT_KEY, ...soignants.map((s) => s.id)],
        selectedSoignantIDs,
      ),
    }
  }
  if (mode === 'pathway' && selectedPathwayTemplateIDs.length > 0) {
    return {
      initialExcludedPathwayIds: excludedOf(
        [NO_PATHWAY_KEY, ...(pathwayTemplates ?? []).map((t) => t.id)],
        selectedPathwayTemplateIDs,
      ),
    }
  }
  if (mode === 'location' && selectedLocationIDs.length > 0) {
    // Le filtre par salle ne montre jamais les créneaux sans salle.
    return {
      initialExcludedLocationIds: excludedOf(
        [NO_LOCATION_KEY, ...(locations ?? []).map((l) => l.id)],
        selectedLocationIDs,
      ),
    }
  }
  return {}
}
