import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  PatientPortalApi,
  type PortalSettings,
  type PortalStatus,
} from '../api/patientPortal.api.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import { useToast } from '../hooks/useToast.ts'

const statusKey = (patientID: string) => ['patient-portal', patientID]
const SETTINGS_KEY = ['patient-portal-settings']

export const usePatientPortalQuery = (patientID: string) =>
  useQuery({
    queryKey: statusKey(patientID),
    queryFn: () => PatientPortalApi.status(patientID),
  })

export const usePatientPortalMutations = (patientID: string) => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const setStatus = (status: PortalStatus) =>
    queryClient.setQueryData(statusKey(patientID), status)
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: statusKey(patientID) })
  const onError = (error: Error) =>
    toast({
      title: error.message,
      severity: TOAST_SEVERITY.ERROR,
    })

  return {
    invite: useMutation({
      mutationFn: (email?: string) => PatientPortalApi.invite(patientID, email),
      onSuccess: ({ status }) => {
        setStatus(status)
        toast({ title: 'Invitation envoyée', severity: TOAST_SEVERITY.SUCCESS })
      },
      onError,
    }),
    revoke: useMutation({
      mutationFn: () => PatientPortalApi.revoke(patientID),
      onSuccess: (status) => {
        setStatus(status)
        toast({ title: 'Accès coupé', severity: TOAST_SEVERITY.SUCCESS })
      },
      onError,
    }),
    share: useMutation({
      mutationFn: (
        body: Parameters<typeof PatientPortalApi.shareDocument>[1],
      ) => PatientPortalApi.shareDocument(patientID, body),
      onSuccess: () => {
        refresh()
        toast({ title: 'Document partagé', severity: TOAST_SEVERITY.SUCCESS })
      },
      onError,
    }),
    remove: useMutation({
      mutationFn: (documentId: string) =>
        PatientPortalApi.deleteDocument(patientID, documentId),
      onSuccess: refresh,
      onError,
    }),
  }
}

export const usePatientPortalSettingsQuery = () =>
  useQuery({ queryKey: SETTINGS_KEY, queryFn: PatientPortalApi.settings })

export const useUpdatePatientPortalSettingsMutation = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: (body: Omit<PortalSettings, 'id' | 'name'>) =>
      PatientPortalApi.updateSettings(body),
    onSuccess: (settings) => {
      queryClient.setQueryData(SETTINGS_KEY, settings)
      toast({
        title: 'Réglages enregistrés',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error: Error) =>
      toast({ title: error.message, severity: TOAST_SEVERITY.ERROR }),
  })
}
