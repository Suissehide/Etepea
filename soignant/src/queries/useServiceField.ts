import { useToast } from '@etepea/ui/useToast'
import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { ServiceFieldApi } from '../api/serviceField.api.ts'
import { PATIENT, SERVICE_FIELD } from '../constants/process.constant.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import { useDataFetching } from '../hooks/useDataFetching.ts'
import type {
  ServiceField,
  ServiceFieldCategory,
  UpdateServiceFieldCategoryParams,
  UpdateServiceFieldChoiceParams,
  UpdateServiceFieldParams,
} from '../types/serviceField.ts'

const NO_FIELDS: ServiceField[] = []

const CLES_ECRITURE = new Set<unknown>(
  Object.entries(SERVICE_FIELD)
    .filter(([nom]) => !nom.startsWith('GET'))
    .map(([, cle]) => cle),
)

// Une écriture de la fiche (champ, choix, catégorie) en cours : l'en-tête de l'éditeur affiche « Enregistrement… ».
export const useEnregistrementFicheEnCours = () =>
  useIsMutating({
    predicate: (m) => CLES_ECRITURE.has(m.options.mutationKey?.[0]),
  }) > 0

export const useServiceFieldsQuery = () => {
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: [SERVICE_FIELD.GET_ALL],
    queryFn: ServiceFieldApi.getAll,
    retry: 0,
  })

  useDataFetching({ isPending, isError, error })

  return { fields: data ?? NO_FIELDS, isPending, isError, refetch }
}

const NO_CATEGORIES: ServiceFieldCategory[] = []

export const useServiceFieldCategoriesQuery = () => {
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: [SERVICE_FIELD.GET_CATEGORIES],
    queryFn: ServiceFieldApi.getCategories,
    retry: 0,
  })

  useDataFetching({ isPending, isError, error })

  return { categories: data ?? NO_CATEGORIES, isPending, isError, refetch }
}

export const useServiceFieldMutations = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const options = <TVariables, TData>(
    mutationKey: string,
    mutationFn: (variables: TVariables) => Promise<TData>,
    errorTitle: string,
    onSuccess?: (data: TData, variables: TVariables) => void,
  ) => ({
    mutationKey: [mutationKey],
    mutationFn,
    onSuccess,
    onError: (error: Error) => {
      toast({
        title: errorTitle,
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [SERVICE_FIELD.GET_ALL] }),
        queryClient.invalidateQueries({
          queryKey: [SERVICE_FIELD.GET_CATEGORIES],
        }),
        queryClient.invalidateQueries({
          queryKey: [PATIENT.GET_ALL_WITH_TAGS],
        }),
      ])
    },
  })

  // Le message depend de `archived` ; `feminin` accorde le participe (Catégorie supprimée).
  const archivedToast = (
    archived: boolean | undefined,
    nom: string,
    feminin = false,
  ) => {
    const e = feminin ? 'e' : ''
    if (archived === true) {
      toast({ title: `${nom} supprimé${e}`, severity: TOAST_SEVERITY.SUCCESS })
    } else if (archived === false) {
      toast({ title: `${nom} restauré${e}`, severity: TOAST_SEVERITY.SUCCESS })
    }
    // Une simple modification n'a pas de toast : l'éditeur affiche « Enregistré ».
  }

  const create = useMutation(
    options(
      SERVICE_FIELD.CREATE,
      ServiceFieldApi.create,
      'Erreur lors de la création du champ',
      () =>
        toast({
          title: 'Champ créé avec succès',
          severity: TOAST_SEVERITY.SUCCESS,
        }),
    ),
  )
  const update = useMutation(
    options(
      SERVICE_FIELD.UPDATE,
      ServiceFieldApi.update,
      'Erreur lors de la modification du champ',
      (_data: ServiceField, variables: UpdateServiceFieldParams) =>
        archivedToast(variables.archived, 'Champ'),
    ),
  )
  const createChoice = useMutation(
    options(
      SERVICE_FIELD.CREATE_CHOICE,
      ServiceFieldApi.createChoice,
      'Erreur lors de l’ajout du choix',
    ),
  )
  const updateChoice = useMutation(
    options(
      SERVICE_FIELD.UPDATE_CHOICE,
      ServiceFieldApi.updateChoice,
      'Erreur lors de la modification du choix',
      (_data: ServiceField, variables: UpdateServiceFieldChoiceParams) =>
        archivedToast(variables.archived, 'Choix'),
    ),
  )
  const reorder = useMutation(
    options(
      SERVICE_FIELD.REORDER,
      ServiceFieldApi.reorder,
      'Erreur lors du réordonnancement des champs',
    ),
  )
  const reorderChoices = useMutation(
    options(
      SERVICE_FIELD.REORDER_CHOICES,
      ServiceFieldApi.reorderChoices,
      'Erreur lors du réordonnancement des choix',
    ),
  )

  const createCategory = useMutation(
    options(
      SERVICE_FIELD.CREATE_CATEGORY,
      ServiceFieldApi.createCategory,
      'Erreur lors de la création de la catégorie',
      () =>
        toast({
          title: 'Catégorie créée avec succès',
          severity: TOAST_SEVERITY.SUCCESS,
        }),
    ),
  )
  const updateCategory = useMutation(
    options(
      SERVICE_FIELD.UPDATE_CATEGORY,
      ServiceFieldApi.updateCategory,
      'Erreur lors de la modification de la catégorie',
      (
        _data: ServiceFieldCategory,
        variables: UpdateServiceFieldCategoryParams,
      ) => archivedToast(variables.archived, 'Catégorie', true),
    ),
  )
  const reorderCategories = useMutation(
    options(
      SERVICE_FIELD.REORDER_CATEGORIES,
      ServiceFieldApi.reorderCategories,
      'Erreur lors du réordonnancement des catégories',
    ),
  )

  const moveBuiltIn = useMutation(
    options(
      SERVICE_FIELD.MOVE_BUILT_IN,
      ServiceFieldApi.moveBuiltIn,
      'Erreur lors du déplacement du champ',
    ),
  )

  const setBuiltInWidth = useMutation(
    options(
      SERVICE_FIELD.SET_BUILT_IN_WIDTH,
      ServiceFieldApi.setBuiltInWidth,
      'Erreur lors du changement de largeur',
    ),
  )

  return {
    moveBuiltIn,
    setBuiltInWidth,
    create,
    update,
    createChoice,
    updateChoice,
    reorder,
    reorderChoices,
    createCategory,
    updateCategory,
    reorderCategories,
  }
}
