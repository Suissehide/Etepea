import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ThematicApi } from '../api/thematic.api.ts'
import { undoToastAction } from '../components/custom/undoToastAction.tsx'
import { SUB_THEMATIC, THEMATIC } from '../constants/process.constant.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import { useCan } from '../hooks/useCan.ts'
import { useDataFetching } from '../hooks/useDataFetching.ts'
import {
  restoreForTenant,
  snapshotForTenant,
} from '../hooks/useTenantSwitch.ts'
import { useToast } from '../hooks/useToast.ts'
import type { Thematic } from '../types/thematic.ts'

// * QUERIES

export const useThematicQueries = (archived = false) => {
  // Sans « Listes de choix », le back refuse : liste vide plutôt qu'une erreur à chaque écran.
  const autorise = useCan('referentials:read')
  const {
    data: thematics,
    isPending,
    isError,
    error,
  } = useQuery({
    queryKey: [THEMATIC.GET_ALL, archived],
    queryFn: () => (autorise ? ThematicApi.getAll(archived) : []),
    retry: 0,
  })

  useDataFetching({
    isPending,
    isError,
    error,
  })

  return { thematics, isPending, error }
}

// * MUTATIONS

export const useThematicMutations = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  // Creation et modification attendent le serveur : un nom refuse ne doit pas apparaitre puis disparaitre.
  const createThematic = useMutation({
    mutationKey: [THEMATIC.CREATE],
    mutationFn: ThematicApi.create,
    onSuccess: () => {
      toast({
        title: 'Thématique créée avec succès',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error) => {
      toast({
        title: 'Erreur lors de la création de la thématique',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: [THEMATIC.GET_ALL] })
      await queryClient.invalidateQueries({ queryKey: [SUB_THEMATIC.GET_ALL] })
    },
  })

  const restoreThematic = useMutation({
    mutationKey: [THEMATIC.RESTORE],
    mutationFn: (thematicID: string) =>
      ThematicApi.update({ id: thematicID, archived: false }),
    onSuccess: () => {
      toast({
        title: 'Thématique restaurée',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error) => {
      toast({
        title: 'Erreur lors de la restauration de la thématique',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: [THEMATIC.GET_ALL] })
    },
  })

  const archiveThematic = useMutation({
    mutationKey: [THEMATIC.ARCHIVE],
    mutationFn: ThematicApi.archive,
    onMutate: async (thematicID: string) => {
      await queryClient.cancelQueries({ queryKey: [THEMATIC.GET_ALL] })

      const previousThematics = snapshotForTenant(queryClient, [
        THEMATIC.GET_ALL,
        false,
      ])
      queryClient.setQueryData(
        [THEMATIC.GET_ALL, false],
        (oldThematics: Thematic[]) =>
          oldThematics?.filter(
            (thematic: Thematic) => thematic.id !== thematicID,
          ),
      )

      return { previousThematics }
    },
    onSuccess: (_, thematicID) => {
      // L'archivage est deja reversible cote serveur : « Annuler » rejoue une
      // restauration, il n'y a rien a rattraper dans un delai.
      toast({
        title: 'Thématique supprimée',
        message: 'Les rendez-vous existants la conservent.',
        severity: TOAST_SEVERITY.SUCCESS,
        action: undoToastAction(() => restoreThematic.mutate(thematicID)),
      })
    },
    onError: (error, __, context) => {
      restoreForTenant(queryClient, context?.previousThematics)

      toast({
        title: 'Erreur lors de la suppression de la thématique',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: [THEMATIC.GET_ALL] })
    },
  })

  const updateThematic = useMutation({
    mutationKey: [THEMATIC.UPDATE],
    mutationFn: ThematicApi.update,
    onSuccess: () => {
      toast({
        title: 'Thématique modifiée avec succès',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error) => {
      toast({
        title: 'Erreur lors de la mise à jour de la thématique',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: [THEMATIC.GET_ALL] })
      await queryClient.invalidateQueries({ queryKey: [SUB_THEMATIC.GET_ALL] })
    },
  })

  // Suppression definitive, depuis la liste archivee. Le serveur refuse en 409
  // tant que quelque chose reference la ligne, et son message nomme quoi.
  const deleteForeverThematic = useMutation({
    mutationKey: [THEMATIC.DELETE_FOREVER],
    mutationFn: ThematicApi.deleteForever,
    onSuccess: () => {
      toast({
        title: 'Thématique supprimée définitivement',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error) => {
      toast({
        title: 'Suppression impossible',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: [THEMATIC.GET_ALL] })
    },
  })

  return {
    createThematic,
    archiveThematic,
    restoreThematic,
    updateThematic,
    deleteForeverThematic,
  }
}
