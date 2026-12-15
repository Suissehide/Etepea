import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { CourrierApi } from '../api/courrier.api.ts'
import { COURRIER } from '../constants/process.constant.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import { useDataFetching } from '../hooks/useDataFetching.ts'
import { useToast } from '../hooks/useToast.ts'

export const useLetterTemplatesQuery = (archived = false) => {
  const { data, isPending, isError, error } = useQuery({
    queryKey: [COURRIER.TEMPLATES, archived],
    queryFn: () => CourrierApi.templates(archived),
    retry: 0,
  })
  useDataFetching({ isPending, isError, error })
  return { templates: data ?? [], isPending }
}

export const usePatientDocumentsQuery = (patientID: string) => {
  const { data, isPending, isError, error } = useQuery({
    queryKey: [COURRIER.DOCUMENTS, patientID],
    queryFn: () => CourrierApi.documents(patientID),
    retry: 0,
  })
  useDataFetching({ isPending, isError, error })
  return { documents: data ?? [], isPending }
}

export const useCourrierMutations = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const onError = (error: Error) =>
    toast({
      title: 'Erreur',
      message: error.message,
      severity: TOAST_SEVERITY.ERROR,
    })
  const createTemplate = useMutation({
    mutationFn: CourrierApi.createTemplate,
    onError,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: [COURRIER.TEMPLATES] }),
  })
  const updateTemplate = useMutation({
    mutationFn: CourrierApi.updateTemplate,
    onError,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: [COURRIER.TEMPLATES] }),
  })
  const createDocument = useMutation({
    mutationFn: CourrierApi.createDocument,
    onError,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: [COURRIER.DOCUMENTS] }),
  })
  return { createTemplate, updateTemplate, createDocument }
}
