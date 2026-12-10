import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import { SubThematicApi } from '../api/subThematic.api.ts'
import { SUB_THEMATIC } from '../constants/process.constant.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import { useCan } from '../hooks/useCan.ts'
import { useDataFetching } from '../hooks/useDataFetching.ts'
import { useToast } from '../hooks/useToast.ts'

export const useSubThematicQueries = (archived = false) => {
  // Sans « Listes de choix », le back refuse : liste vide plutôt qu'une erreur à chaque écran.
  const autorise = useCan('referentials:read')
  const {
    data: subThematics,
    isPending,
    isError,
    error,
  } = useQuery({
    queryKey: [SUB_THEMATIC.GET_ALL, archived],
    queryFn: () => (autorise ? SubThematicApi.getAll(archived) : []),
    retry: 0,
  })
  useDataFetching({ isPending, isError, error })
  return { subThematics, isPending }
}

// Création, modification, suppression et restauration passent par le même enregistrement.
export const useSaveSubThematic = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationKey: [SUB_THEMATIC.SAVE],
    mutationFn: SubThematicApi.save,
    onError: (error) => {
      toast({
        title: "Erreur lors de l'enregistrement de la sous-thématique",
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: [SUB_THEMATIC.GET_ALL] }),
  })
}

// Sous-thématiques proposées sur un créneau de la thématique `thematicId` ; l'actuelle reste proposée.
export const useSubThematicOptions = (
  thematicId: string | null | undefined,
  current?: { id?: string | null; name?: string },
) => {
  const { subThematics } = useSubThematicQueries()
  return useMemo(() => {
    const options = (subThematics ?? [])
      .filter((s) => s.thematics.some((t) => t.id === thematicId))
      .map((s) => ({ value: s.id, label: `${s.name} (${s.duration} min)` }))
    if (current?.id && !options.some((o) => o.value === current.id)) {
      options.push({ value: current.id, label: current.name ?? '' })
    }
    return options.sort((a, b) => a.label.localeCompare(b.label, 'fr'))
  }, [subThematics, thematicId, current?.id, current?.name])
}
