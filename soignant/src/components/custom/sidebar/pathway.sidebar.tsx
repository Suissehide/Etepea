import { Button } from '@etepea/ui/button'
import { hexToRGBA } from '@etepea/ui/color'
import { Draggable } from '@fullcalendar/react/interaction'
import {
  ChevronDown,
  ChevronUp,
  Info,
  LibraryBig,
  Loader2Icon,
  Pencil,
  Plus,
  Route,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { useCan } from '@/hooks/useCan.ts'
import { estBrouillon } from '@/libs/brouillon.ts'
import {
  usePathwayTemplateMutations,
  usePathwayTemplateQueries,
} from '../../../queries/usePathwayTemplate.ts'
import { usePathwayTemplateEditStore } from '../../../store/usePathwayTemplateEditStore.ts'
import { usePlanningStore } from '../../../store/usePlanningStore.ts'
import type { PathwayTemplate } from '../../../types/pathwayTemplate.ts'
import { EtiquetteEtatParcours } from '../brouillon.tsx'
import AddPathwayForm from '../popup/addPathwayForm.tsx'
import PathwayFromModelForm from '../popup/pathwayFromModelForm.tsx'
import PathwayTemplatesSummary from '../popup/pathwayTemplatesSummary.tsx'
import PathwayTemplateSheet from '../sheet/pathwayTemplateSheet.tsx'

function SidebarPathway() {
  const canEditTemplates = useCan('pathway-templates:write')
  const containerRef = useRef<HTMLDivElement>(null)
  const [openSheetId, setOpenSheetId] = useState('')

  const { pathwayTemplates, isPending } = usePathwayTemplateQueries({
    brouillons: true,
  })
  const { reorderPathwayTemplates } = usePathwayTemplateMutations()
  const { currentPathwayTemplate, setPathwayTemplate, clearPathwayTemplate } =
    usePathwayTemplateEditStore(
      useShallow((state) => ({
        currentPathwayTemplate: state.currentPathwayTemplate,
        setPathwayTemplate: state.setPathwayTemplate,
        clearPathwayTemplate: state.clearPathwayTemplate,
      })),
    )

  const viewStart = usePlanningStore((state) => state.viewStart)

  const handleEditPathwayTemplate = (pathwayTemplate: PathwayTemplate) => {
    if (!canEditTemplates) {
      return
    }
    if (currentPathwayTemplate?.id === pathwayTemplate.id) {
      clearPathwayTemplate()
    } else {
      setPathwayTemplate(pathwayTemplate, viewStart)
    }
  }

  const handleMove = useCallback(
    (index: number, direction: 'up' | 'down') => {
      if (!pathwayTemplates) {
        return
      }
      const targetIndex = direction === 'up' ? index - 1 : index + 1
      if (targetIndex < 0 || targetIndex >= pathwayTemplates.length) {
        return
      }

      const newOrder = pathwayTemplates.map((t) => t.id)
      const [movedId] = newOrder.splice(index, 1)
      newOrder.splice(targetIndex, 0, movedId)

      reorderPathwayTemplates.mutate(newOrder)
    },
    [pathwayTemplates, reorderPathwayTemplates],
  )

  useEffect(() => {
    if (containerRef.current) {
      new Draggable(containerRef.current, {
        itemSelector: 'li[data-pathway-id]',
      })
    }
  }, [])

  return (
    <>
      <div className="pl-2 pr-1 flex justify-between items-center text-text-light py-1">
        <p>Parcours</p>
        <div className="flex items-center gap-1">
          <PathwayTemplatesSummary
            onShowInPlanning={(template) =>
              canEditTemplates && setPathwayTemplate(template, viewStart)
            }
          />
          {canEditTemplates && (
            <PathwayFromModelForm
              trigger={
                <Button
                  variant="outline"
                  size="icon"
                  title="Créer depuis un modèle"
                  aria-label="Créer depuis un modèle"
                >
                  <LibraryBig className="w-5 h-5" />
                </Button>
              }
            />
          )}
          {canEditTemplates && (
            <AddPathwayForm
              trigger={
                <Button variant="gradient" size="icon">
                  <Plus className="w-5 h-5" />
                </Button>
              }
            />
          )}
        </div>
      </div>
      <div ref={containerRef} className="pb-1 flex-1 flex flex-col min-h-0">
        {isPending ? (
          <div className="h-full flex justify-center items-center">
            <Loader2Icon className="size-10 animate-spin text-foreground" />
          </div>
        ) : (
          <ul className="flex-1 flex flex-col min-h-0 space-y-1.5 overflow-y-auto">
            {pathwayTemplates?.map((pathwayTemplate, index) => {
              const isSelected =
                currentPathwayTemplate?.id === pathwayTemplate.id
              const brouillon = estBrouillon(pathwayTemplate)

              return (
                <li
                  key={pathwayTemplate.id}
                  data-pathway-id={pathwayTemplate.id}
                  data-pathway-name={pathwayTemplate.name}
                  className={`group rounded border transition-all hover:shadow-md ${
                    isSelected
                      ? 'border-border-dark shadow-sm'
                      : 'border-border bg-white'
                  } ${brouillon ? 'border-dashed' : ''}`}
                  style={{
                    borderLeftColor: pathwayTemplate.color,
                    borderLeftWidth: '6px',
                    ...(brouillon && {
                      borderLeftStyle: 'solid',
                      borderLeftColor: 'transparent',
                      backgroundImage: `linear-gradient(transparent 20%, ${pathwayTemplate.color} 20% 80%, transparent 80%)`,
                      backgroundOrigin: 'border-box',
                      backgroundSize: '6px 10px',
                      backgroundRepeat: 'no-repeat round',
                    }),
                    ...(isSelected && {
                      backgroundColor: hexToRGBA(pathwayTemplate.color, 0.15),
                    }),
                  }}
                >
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => handleEditPathwayTemplate(pathwayTemplate)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 text-left cursor-pointer"
                    >
                      <div
                        className="flex-shrink-0 w-7 h-7 rounded-md flex items-center justify-center"
                        style={{
                          backgroundColor: hexToRGBA(
                            pathwayTemplate.color,
                            0.15,
                          ),
                          color: pathwayTemplate.color,
                        }}
                      >
                        <Route className="w-4 h-4" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-medium text-foreground truncate">
                            {pathwayTemplate.name}
                          </span>
                          {brouillon && (
                            <EtiquetteEtatParcours
                              brouillon
                              className="px-1.5 py-0 text-[10px]"
                            />
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          <span
                            className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none"
                            style={{
                              backgroundColor: hexToRGBA(
                                pathwayTemplate.color,
                                0.25,
                              ),
                            }}
                          >
                            {pathwayTemplate.mainTag}
                          </span>
                          {(pathwayTemplate.secondaryTags ?? []).map((tag) => (
                            <span
                              key={tag}
                              className="inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted leading-none"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    </button>

                    {canEditTemplates && (
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {index > 0 && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleMove(index, 'up')
                            }}
                            className="flex-shrink-0 h-6 w-6 text-text-dark"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </Button>
                        )}
                        {pathwayTemplates &&
                          index < pathwayTemplates.length - 1 && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleMove(index, 'down')
                              }}
                              className="flex-shrink-0 h-6 w-6 text-text-dark"
                            >
                              <ChevronDown className="w-4 h-4" />
                            </Button>
                          )}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation()
                            setOpenSheetId(pathwayTemplate.id)
                          }}
                          className="flex-shrink-0 h-6 w-6 text-text-dark"
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
            {pathwayTemplates?.some(estBrouillon) && (
              <li className="flex gap-1.5 px-1 pt-1 text-xs leading-snug text-text-light">
                <Info className="mt-px size-3.5 shrink-0" />
                Un parcours en brouillon n'est visible que dans Planning.
              </li>
            )}
          </ul>
        )}
      </div>

      <PathwayTemplateSheet
        open={!!openSheetId}
        setOpen={setOpenSheetId}
        pathwayTemplateID={openSheetId}
      />
    </>
  )
}

export default SidebarPathway
