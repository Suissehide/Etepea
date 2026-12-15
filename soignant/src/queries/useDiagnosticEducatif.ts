import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  DiagnosticEducatifApi,
  DiagnosticEducatifTemplateApi,
  DiagnosticPresetApi,
} from '../api/diagnosticEducatif.api.ts'
import { undoToastAction } from '../components/custom/undoToastAction.tsx'
import {
  DIAGNOSTIC_EDUCATIF,
  DIAGNOSTIC_EDUCATIF_TEMPLATE,
} from '../constants/process.constant.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import { useDataFetching } from '../hooks/useDataFetching.ts'
import { useToast } from '../hooks/useToast.ts'
import type {
  CreateDiagnosticEducatifParams,
  CreateDiagnosticEducatifTemplateParams,
  DiagnosticEducatif,
  UpdateDiagnosticEducatifParams,
  UpdateDiagnosticEducatifTemplateParams,
} from '../types/diagnosticEducatif.ts'

export const useDiagnosticsByPatientQuery = (patientId: string) => {
  const {
    data: diagnostics,
    isPending,
    isError,
    error,
  } = useQuery<DiagnosticEducatif[]>({
    queryKey: [DIAGNOSTIC_EDUCATIF.GET_BY_PATIENT, patientId],
    queryFn: () => DiagnosticEducatifApi.getByPatient(patientId),
    enabled: !!patientId,
    retry: 0,
  })
  useDataFetching({ isPending, isError, error })
  return { diagnostics, isPending }
}

export const useDiagnosticTemplatesQuery = (archived = false) => {
  const {
    data: templates,
    isPending,
    isError,
    error,
  } = useQuery({
    queryKey: [DIAGNOSTIC_EDUCATIF_TEMPLATE.GET_ALL, archived],
    queryFn: () => DiagnosticEducatifTemplateApi.getAll(archived),
    retry: 0,
  })
  useDataFetching({ isPending, isError, error })
  return { templates, isPending }
}

export const useDiagnosticMutations = (patientId: string) => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const queryKey = [DIAGNOSTIC_EDUCATIF.GET_BY_PATIENT, patientId]

  const createDiagnostic = useMutation({
    mutationFn: (params: CreateDiagnosticEducatifParams) =>
      DiagnosticEducatifApi.create(params),
    onSuccess: () => {
      toast({ title: 'Diagnostic créé', severity: TOAST_SEVERITY.SUCCESS })
      queryClient.invalidateQueries({ queryKey })
    },
    onError: (error) => {
      toast({
        title: 'Erreur lors de la création',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
  })

  // Enregistrement automatique : pas de toast de succès, le formulaire affiche l'heure.
  const updateDiagnostic = useMutation({
    mutationFn: (params: UpdateDiagnosticEducatifParams) =>
      DiagnosticEducatifApi.update(params),
    onSuccess: (saved) => {
      queryClient.setQueryData<DiagnosticEducatif[]>(queryKey, (old) =>
        old?.map((d) => (d.id === saved.id ? saved : d)),
      )
    },
    onError: (error) => {
      toast({
        title: 'Erreur lors de la mise à jour',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
  })

  const deleteDiagnostic = useMutation({
    mutationFn: ({ diagnosticId }: { diagnosticId: string }) =>
      DiagnosticEducatifApi.delete(patientId, diagnosticId),
    onSuccess: () => {
      toast({ title: 'Diagnostic supprimé', severity: TOAST_SEVERITY.SUCCESS })
      queryClient.invalidateQueries({ queryKey })
    },
    onError: (error) => {
      toast({
        title: 'Erreur lors de la suppression',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
  })

  return { createDiagnostic, updateDiagnostic, deleteDiagnostic }
}

export const useDiagnosticTemplateMutations = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const queryKey = [DIAGNOSTIC_EDUCATIF_TEMPLATE.GET_ALL]

  const createTemplate = useMutation({
    mutationFn: (params: CreateDiagnosticEducatifTemplateParams) =>
      DiagnosticEducatifTemplateApi.create(params),
    onSuccess: () => {
      toast({ title: 'Modèle créé', severity: TOAST_SEVERITY.SUCCESS })
      queryClient.invalidateQueries({ queryKey })
    },
    onError: (error) =>
      toast({
        title: 'Erreur',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      }),
  })

  const updateTemplate = useMutation({
    mutationFn: (params: UpdateDiagnosticEducatifTemplateParams) =>
      DiagnosticEducatifTemplateApi.update(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey })
      queryClient.invalidateQueries({
        queryKey: [DIAGNOSTIC_EDUCATIF_TEMPLATE.ANSWER_COUNTS],
      })
    },
    onError: (error) =>
      toast({
        title: 'Erreur',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      }),
  })

  const restoreTemplate = useMutation({
    mutationKey: [DIAGNOSTIC_EDUCATIF_TEMPLATE.RESTORE],
    mutationFn: (id: string) =>
      DiagnosticEducatifTemplateApi.update({ id, archived: false }),
    onSuccess: () => {
      toast({ title: 'Modèle restauré', severity: TOAST_SEVERITY.SUCCESS })
      queryClient.invalidateQueries({ queryKey })
    },
    onError: (error) =>
      toast({
        title: 'Erreur lors de la restauration du modèle',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      }),
  })

  const archiveTemplate = useMutation({
    mutationKey: [DIAGNOSTIC_EDUCATIF_TEMPLATE.ARCHIVE],
    mutationFn: (id: string) => DiagnosticEducatifTemplateApi.archive(id),
    onSuccess: (_, id) => {
      toast({
        title: 'Modèle supprimé',
        message: 'Les diagnostics déjà remplis le conservent.',
        severity: TOAST_SEVERITY.SUCCESS,
        action: undoToastAction(() => restoreTemplate.mutate(id)),
      })
      queryClient.invalidateQueries({ queryKey })
    },
    onError: (error) =>
      toast({
        title: 'Erreur lors de la suppression du modèle',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      }),
  })

  return {
    createTemplate,
    updateTemplate,
    archiveTemplate,
    restoreTemplate,
  }
}

export const useDiagnosticAnswerCountsQuery = (templateId?: string) => {
  const { data } = useQuery({
    queryKey: [DIAGNOSTIC_EDUCATIF_TEMPLATE.ANSWER_COUNTS, templateId],
    queryFn: () => DiagnosticEducatifTemplateApi.answerCounts(templateId ?? ''),
    enabled: !!templateId,
    retry: 0,
  })
  return data ?? {}
}

export const useDiagnosticLibraryQuery = () => {
  const { data, isPending } = useQuery({
    queryKey: [DIAGNOSTIC_EDUCATIF_TEMPLATE.LIBRARY],
    queryFn: () => DiagnosticEducatifTemplateApi.library(),
    retry: 0,
  })
  return { library: data ?? [], isPending }
}

// * BIBLIOTHEQUE (super-admin)

export const useDiagnosticPresetsQuery = (archived = false) => {
  const { data, isPending, isError, error } = useQuery({
    queryKey: [DIAGNOSTIC_EDUCATIF_TEMPLATE.PRESETS, archived],
    queryFn: () => DiagnosticPresetApi.getAll(archived),
    retry: 0,
  })
  useDataFetching({ isPending, isError, error })
  return { presets: data ?? [], isPending }
}

export const useDiagnosticPresetQuery = (id: string) => {
  const { data, isPending, isError, error } = useQuery({
    queryKey: [DIAGNOSTIC_EDUCATIF_TEMPLATE.PRESETS, 'detail', id],
    queryFn: () => DiagnosticPresetApi.getByID(id),
    retry: 0,
  })
  useDataFetching({ isPending, isError, error })
  return { preset: data, isPending }
}

export const useDiagnosticPresetMutations = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const onError = (error: Error) =>
    toast({
      title: 'Erreur',
      message: error.message,
      severity: TOAST_SEVERITY.ERROR,
    })
  const onSettled = () =>
    queryClient.invalidateQueries({
      queryKey: [DIAGNOSTIC_EDUCATIF_TEMPLATE.PRESETS],
    })

  const createPreset = useMutation({
    mutationFn: DiagnosticPresetApi.create,
    onError,
    onSettled,
  })
  const updatePreset = useMutation({
    mutationFn: DiagnosticPresetApi.update,
    onError,
    onSettled,
  })
  return { createPreset, updatePreset }
}
