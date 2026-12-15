import type { ReactNode } from 'react'

import { usePathwayTemplateQueries } from '../../../queries/usePathwayTemplate.ts'
import { useDashboardFilterStore } from '../../../store/useDashboardFilterStore.ts'
import { NO_PATHWAY_COLOR, NO_PATHWAY_KEY } from '../planning/pathwayFilter.tsx'
import FiltreListe from './filtreListe.tsx'

interface PathwayTemplateFilterSectionProps {
  /** Titre de la section : texte simple ou sélecteur de mode. */
  title: ReactNode
}

function PathwayTemplateFilterSection({
  title,
}: PathwayTemplateFilterSectionProps) {
  const { pathwayTemplates, isPending } = usePathwayTemplateQueries()
  const togglePathwayTemplate = useDashboardFilterStore(
    (state) => state.togglePathwayTemplate,
  )
  const selectAllPathwayTemplates = useDashboardFilterStore(
    (state) => state.selectAllPathwayTemplates,
  )
  const unselectPathwayTemplates = useDashboardFilterStore(
    (state) => state.unselectPathwayTemplates,
  )
  const selection = useDashboardFilterStore(
    (state) => state.selectedPathwayTemplateIDs,
  )

  const items = [
    {
      id: NO_PATHWAY_KEY,
      name: 'Hors parcours',
      couleur: NO_PATHWAY_COLOR,
      apart: true,
    },
    ...(pathwayTemplates ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      couleur: t.color,
    })),
  ]

  return (
    <FiltreListe
      title={title}
      items={items}
      selection={selection}
      isPending={isPending}
      onToggle={togglePathwayTemplate}
      onTous={selectAllPathwayTemplates}
      onAucun={() => unselectPathwayTemplates()}
    />
  )
}

export default PathwayTemplateFilterSection
