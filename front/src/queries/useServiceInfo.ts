import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ServiceInfoApi } from '../api/serviceInfo.api.ts'
import { SERVICE_INFO } from '../constants/process.constant.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import { useToast } from '../hooks/useToast.ts'

// `enabled` : garde de ROUTE, comme les jeux d'indicateurs (le panneau vit aussi hors service).
export const useServiceInfoQuery = (enabled = true) => {
  const { data } = useQuery({
    queryKey: [SERVICE_INFO.GET],
    queryFn: ServiceInfoApi.get,
    enabled,
  })
  return { info: data }
}

export const useUpdateServiceInfoMutation = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: ServiceInfoApi.update,
    onSuccess: (info) => {
      queryClient.setQueryData([SERVICE_INFO.GET], info)
      toast({
        title: 'Infos du service enregistrées',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error: Error) =>
      toast({
        title: "Erreur lors de l'enregistrement",
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      }),
  })
}
