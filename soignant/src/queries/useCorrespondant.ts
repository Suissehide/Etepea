import { useToast } from '@etepea/ui/useToast'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { CorrespondantApi } from '../api/correspondant.api.ts'
import { CORRESPONDANT } from '../constants/process.constant.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import { useDataFetching } from '../hooks/useDataFetching.ts'

export const useCorrespondantsQuery = (archived = false) => {
  const { data, isPending, isError, error } = useQuery({
    queryKey: [CORRESPONDANT.LISTE, archived],
    queryFn: () => CorrespondantApi.liste(archived),
    retry: 0,
  })
  useDataFetching({ isPending, isError, error })
  return { correspondants: data ?? [], isPending }
}

export const usePatientsDuCorrespondantQuery = (id: string | undefined) => {
  const { data } = useQuery({
    queryKey: [CORRESPONDANT.PATIENTS, id],
    queryFn: () => CorrespondantApi.patients(id as string),
    enabled: Boolean(id),
    retry: 0,
  })
  return data ?? []
}

export const useCorrespondantsDuDossierQuery = (patientID: string) => {
  const { data, isPending, isError, error } = useQuery({
    queryKey: [CORRESPONDANT.DU_DOSSIER, patientID],
    queryFn: () => CorrespondantApi.duDossier(patientID),
    retry: 0,
  })
  useDataFetching({ isPending, isError, error })
  return { liens: data ?? [], isPending }
}

export const useCorrespondantMutations = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const onError = (error: Error) =>
    toast({
      title: 'Erreur',
      message: error.message,
      severity: TOAST_SEVERITY.ERROR,
    })
  // Un nom ou une adresse modifiés se voient aussi dans les dossiers qui le citent.
  const rafraichir = () =>
    Promise.all(
      Object.values(CORRESPONDANT).map((cle) =>
        queryClient.invalidateQueries({ queryKey: [cle] }),
      ),
    )
  const options = { onError, onSettled: rafraichir }
  return {
    creer: useMutation({ mutationFn: CorrespondantApi.creer, ...options }),
    modifier: useMutation({
      mutationFn: CorrespondantApi.modifier,
      ...options,
    }),
    lier: useMutation({ mutationFn: CorrespondantApi.lier, ...options }),
    modifierLien: useMutation({
      mutationFn: CorrespondantApi.modifierLien,
      ...options,
    }),
    delier: useMutation({ mutationFn: CorrespondantApi.delier, ...options }),
  }
}
