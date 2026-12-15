import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { CompetenceApi } from '../api/competence.api.ts'
import { PatientServiceFileApi } from '../api/patientServiceFile.api.ts'
import {
  COMPETENCE,
  PATIENT_SERVICE_FILE,
} from '../constants/process.constant.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import { useDataFetching } from '../hooks/useDataFetching.ts'
import { useToast } from '../hooks/useToast.ts'
import type { Education } from '../types/education.ts'

export const useCompetencesQuery = (archived = false) => {
  const { data, isPending, isError, error } = useQuery({
    queryKey: [COMPETENCE.GET_ALL, archived],
    queryFn: () => CompetenceApi.getAll(archived),
    retry: 0,
  })
  useDataFetching({ isPending, isError, error })
  return { competences: data ?? [], isPending }
}

export const useCompetenceMutations = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const options = {
    onError: (error: Error) =>
      toast({
        title: 'Erreur',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: [COMPETENCE.GET_ALL] }),
  }
  const createCompetence = useMutation({
    mutationFn: CompetenceApi.create,
    ...options,
  })
  const updateCompetence = useMutation({
    mutationFn: CompetenceApi.update,
    ...options,
  })
  return { createCompetence, updateCompetence }
}

// Remplace tout le suivi éducatif ; le cache est mis à jour sans toast de succès.
export const useEducationMutation = (patientID: string) => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: (education: Education) =>
      PatientServiceFileApi.update({ patientID, education }),
    onSuccess: (serviceFile) =>
      queryClient.setQueryData(
        [PATIENT_SERVICE_FILE.GET_BY_PATIENT, patientID],
        serviceFile,
      ),
    onError: (error: Error) =>
      toast({
        title: "Le suivi éducatif n'a pas été enregistré",
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      }),
  })
}
