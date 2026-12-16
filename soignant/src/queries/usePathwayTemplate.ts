import { useToast } from '@etepea/ui/useToast'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { PathwayTemplateApi } from '../api/pathwayTemplate.api.ts'
import {
  PATHWAY,
  PATHWAY_TEMPLATE,
  SLOT,
} from '../constants/process.constant.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import { useDataFetching } from '../hooks/useDataFetching.ts'
import {
  restoreForTenant,
  snapshotForTenant,
} from '../hooks/useTenantSwitch.ts'
import {
  type OptionsBrouillons,
  sansParcoursBrouillons,
} from '../libs/brouillon.ts'
import { slugify, telecharger } from '../libs/csv.ts'
import type {
  CreatePathwayTemplateParams,
  PathwayTemplate,
  UpdatePathwayTemplateParams,
} from '../types/pathwayTemplate.ts'

// * QUERIES

// Sans les parcours en brouillon, sauf `{ brouillons: true }` (Planning).
export const usePathwayTemplateQueries = ({
  brouillons = false,
}: OptionsBrouillons = {}) => {
  const getAllPathwayTemplates = async () => {
    return await PathwayTemplateApi.getAll()
  }
  const {
    data: pathwayTemplates,
    isPending,
    isError,
    error,
  } = useQuery({
    queryKey: [PATHWAY_TEMPLATE.GET_ALL],
    queryFn: getAllPathwayTemplates,
    select: brouillons ? undefined : sansParcoursBrouillons,
    retry: 0,
  })

  useDataFetching({
    isPending,
    isError,
    error,
  })

  return { pathwayTemplates, isPending, error }
}

export const usePathwayTemplateByIDQuery = (
  pathwayTemplateID: string,
  options = {},
) => {
  const {
    data: pathwayTemplate,
    isPending,
    isError,
    error,
    refetch,
    isFetched,
  } = useQuery({
    queryKey: [PATHWAY_TEMPLATE.GET_BY_ID, pathwayTemplateID],
    queryFn: () => PathwayTemplateApi.getByID(pathwayTemplateID),
    enabled: !!pathwayTemplateID,
    retry: 0,
    ...options,
  })

  useDataFetching({
    isPending,
    isError,
    error,
  })

  return { pathwayTemplate, isPending, isError, error, refetch, isFetched }
}

// * MUTATIONS

export const usePathwayTemplateMutations = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const createPathwayTemplate = useMutation({
    mutationKey: [PATHWAY_TEMPLATE.CREATE],
    mutationFn: PathwayTemplateApi.create,
    onMutate: async (newPathwayTemplate: CreatePathwayTemplateParams) => {
      await queryClient.cancelQueries({ queryKey: [PATHWAY_TEMPLATE.GET_ALL] })

      const previousPathwayTemplates = snapshotForTenant(queryClient, [
        PATHWAY_TEMPLATE.GET_ALL,
      ])
      queryClient.setQueryData(
        [PATHWAY_TEMPLATE.GET_ALL],
        (oldPathwayTemplates: PathwayTemplate[]) => [
          ...(oldPathwayTemplates || []),
          { ...newPathwayTemplate, draft: true },
        ],
      )

      return { previousPathwayTemplates }
    },
    onSuccess: () => {
      toast({
        title: 'Template de parcours créé avec succès',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error, __, context) => {
      restoreForTenant(queryClient, context?.previousPathwayTemplates)

      toast({
        title: 'Erreur lors de la création du template de parcours',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: [PATHWAY_TEMPLATE.GET_ALL],
      })
    },
  })

  const deletePathwayTemplate = useMutation({
    mutationKey: [PATHWAY_TEMPLATE.DELETE],
    mutationFn: PathwayTemplateApi.delete,
    onMutate: async (pathwayTemplateID) => {
      await queryClient.cancelQueries({ queryKey: [PATHWAY_TEMPLATE.GET_ALL] })

      const previousPathwayTemplates = snapshotForTenant(queryClient, [
        PATHWAY_TEMPLATE.GET_ALL,
      ])
      queryClient.setQueryData(
        [PATHWAY_TEMPLATE.GET_ALL],
        (oldPathwayTemplates: PathwayTemplate[]) =>
          oldPathwayTemplates?.filter(
            (pathwayTemplate: PathwayTemplate) =>
              pathwayTemplate.id !== pathwayTemplateID,
          ),
      )

      return { previousPathwayTemplates }
    },
    onSuccess: () => {
      toast({
        title: 'Template de parcours supprimé avec succès',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error, __, context) => {
      restoreForTenant(queryClient, context?.previousPathwayTemplates)

      toast({
        title: 'Erreur lors de la supression du template de parcours',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: [PATHWAY_TEMPLATE.GET_ALL],
      })
    },
  })

  const updatePathwayTemplate = useMutation({
    mutationKey: [PATHWAY_TEMPLATE.UPDATE],
    mutationFn: PathwayTemplateApi.update,
    onMutate: async (updatedPathwayTemplate: UpdatePathwayTemplateParams) => {
      await queryClient.cancelQueries({ queryKey: [PATHWAY_TEMPLATE.GET_ALL] })
      const previousPathwayTemplates = snapshotForTenant(queryClient, [
        PATHWAY_TEMPLATE.GET_ALL,
      ])
      queryClient.setQueryData(
        [PATHWAY_TEMPLATE.GET_ALL],
        (oldPathwayTemplates: PathwayTemplate[]) =>
          oldPathwayTemplates?.map((pathwayTemplate: PathwayTemplate) =>
            pathwayTemplate.id === updatedPathwayTemplate.id
              ? { ...pathwayTemplate, ...updatedPathwayTemplate }
              : pathwayTemplate,
          ),
      )

      return { previousPathwayTemplates }
    },
    onSuccess: () => {
      toast({
        title: 'Template de parcours modifié avec succès',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error, __, context) => {
      restoreForTenant(queryClient, context?.previousPathwayTemplates)

      toast({
        title: 'Erreur lors de la mise à jour du template de parcours',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: [PATHWAY_TEMPLATE.GET_ALL],
      })
    },
  })

  const duplicatePathwayTemplate = useMutation({
    mutationKey: [PATHWAY_TEMPLATE.DUPLICATE],
    mutationFn: PathwayTemplateApi.duplicate,
    onSuccess: () => {
      toast({
        title: 'Parcours dupliqué avec succès',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error) => {
      toast({
        title: 'Erreur lors de la duplication du parcours',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: [PATHWAY_TEMPLATE.GET_ALL],
      })
    },
  })

  const exportProgramme = useMutation({
    mutationKey: [PATHWAY_TEMPLATE.EXPORT],
    mutationFn: async (pathwayTemplateID: string) => {
      const programme =
        await PathwayTemplateApi.exportProgramme(pathwayTemplateID)
      telecharger(
        new Blob([JSON.stringify(programme, null, 2)], {
          type: 'application/json',
        }),
        `${slugify(programme.name)}.etepea.json`,
      )
    },
    onError: (error) => {
      toast({
        title: 'Export impossible',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
  })

  // Crée aussi thématiques et compétences : tout est rechargé.
  const importProgramme = useMutation({
    mutationKey: [PATHWAY_TEMPLATE.IMPORT],
    mutationFn: PathwayTemplateApi.importProgramme,
    onSuccess: (crees) => {
      toast({
        title:
          crees.length > 1
            ? `${crees.length} parcours créés en brouillon`
            : 'Parcours créé en brouillon',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error) => {
      toast({
        title: 'Import impossible',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: () => queryClient.invalidateQueries(),
  })

  const reorderPathwayTemplates = useMutation({
    mutationKey: [PATHWAY_TEMPLATE.REORDER],
    // Deux reorders en vol se bloquent mutuellement en base : on les enchaîne.
    scope: { id: PATHWAY_TEMPLATE.REORDER },
    mutationFn: PathwayTemplateApi.reorder,
    onMutate: async (orderedIds: string[]) => {
      await queryClient.cancelQueries({ queryKey: [PATHWAY_TEMPLATE.GET_ALL] })

      const previousPathwayTemplates = snapshotForTenant(queryClient, [
        PATHWAY_TEMPLATE.GET_ALL,
      ])
      queryClient.setQueryData(
        [PATHWAY_TEMPLATE.GET_ALL],
        (oldPathwayTemplates: PathwayTemplate[]) => {
          if (!oldPathwayTemplates) {
            return oldPathwayTemplates
          }
          const orderMap = new Map(orderedIds.map((id, index) => [id, index]))
          return [...oldPathwayTemplates]
            .map((pt) => ({
              ...pt,
              displayOrder: orderMap.get(pt.id) ?? pt.displayOrder,
            }))
            .sort((a, b) => a.displayOrder - b.displayOrder)
        },
      )

      return { previousPathwayTemplates }
    },
    onError: (_, __, context) => {
      restoreForTenant(queryClient, context?.previousPathwayTemplates)

      toast({
        title: 'Erreur lors de la réorganisation des parcours',
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: [PATHWAY_TEMPLATE.GET_ALL],
      })
    },
  })

  // L'état du parcours décide où se voient ses parcours placés et leurs créneaux.
  const setPathwayTemplateDraft = useMutation({
    mutationKey: [PATHWAY_TEMPLATE.SET_DRAFT],
    mutationFn: PathwayTemplateApi.setDraft,
    onSuccess: (_, { draft }) => {
      toast({
        title: draft ? 'Parcours repassé en brouillon' : 'Parcours publié',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error) => {
      toast({
        title: 'Erreur lors du changement d’état du parcours',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await Promise.all(
        [
          PATHWAY_TEMPLATE.GET_ALL,
          PATHWAY_TEMPLATE.GET_BY_ID,
          PATHWAY.GET_ALL,
          PATHWAY.GET_TRACKING,
          SLOT.GET_ALL,
          SLOT.GET_BY_ID,
        ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      )
    },
  })

  return {
    setPathwayTemplateDraft,
    createPathwayTemplate,
    deletePathwayTemplate,
    updatePathwayTemplate,
    reorderPathwayTemplates,
    duplicatePathwayTemplate,
    importProgramme,
    exportProgramme,
  }
}
