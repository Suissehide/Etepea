import { useToast } from '@etepea/ui/useToast'
import type { QueryClient } from '@tanstack/react-query'
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { SlotApi } from '../api/slot.api.ts'
import { SLOT } from '../constants/process.constant.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import { useDataFetching } from '../hooks/useDataFetching.ts'
import {
  restoreForTenant,
  snapshotForTenant,
} from '../hooks/useTenantSwitch.ts'
import {
  type OptionsBrouillons,
  sansCreneauxBrouillons,
} from '../libs/brouillon.ts'
import { conflictWarning } from '../libs/planningConflicts.ts'
import type {
  CreateSlotParams,
  PlanningConflict,
  Slot,
  SlotDateRange,
  SlotQuery,
  UpdateSlotParams,
} from '../types/slot.ts'

// * QUERIES

// Créneaux où le patient a un rendez-vous, et seulement eux.
export const usePatientSlotsQuery = (patientID?: string) => {
  const {
    data: slots,
    isPending,
    isError,
    error,
  } = useQuery({
    queryKey: [SLOT.GET_ALL, 'patient', patientID],
    queryFn: () => SlotApi.getAll({ patientID }),
    enabled: !!patientID,
    select: sansCreneauxBrouillons,
    retry: 0,
  })

  useDataFetching({
    isPending,
    isError,
    error,
  })

  return { slots, isPending, isError, error }
}

// Tous les créneaux des parcours du patient, internes compris : l'encart rendez-vous du PDF.
export const usePatientPathwaySlotsQuery = (patientID?: string) => {
  const { data: slots } = useQuery({
    queryKey: [SLOT.GET_ALL, 'patient-pathways', patientID],
    queryFn: () => SlotApi.getAll({ pathwaysOfPatientID: patientID }),
    enabled: !!patientID,
    select: sansCreneauxBrouillons,
    retry: 0,
  })
  return { slots }
}

/**
 * La fenêtre fait partie de la clé de cache, et `keepPreviousData` garde la
 * semaine courante à l'écran pendant le chargement de la suivante.
 */
export const useSlotsInRangeQuery = (
  range: SlotQuery | null,
  { brouillons = false }: OptionsBrouillons = {},
) => {
  const {
    data: slots,
    dataUpdatedAt,
    isPending,
    isFetching,
    isError,
    error,
  } = useQuery({
    queryKey: [SLOT.GET_ALL, range?.from, range?.to],
    queryFn: () => SlotApi.getAll(range ?? undefined),
    enabled: !!range,
    // Hors Planning, les créneaux des parcours en brouillon ne se voient pas.
    select: brouillons ? undefined : sansCreneauxBrouillons,
    placeholderData: keepPreviousData,
    retry: 0,
  })

  useDataFetching({
    isPending,
    isError,
    error,
  })

  return { slots, dataUpdatedAt, isPending, isFetching, isError, error }
}

const NO_CONFLICTS: PlanningConflict[] = []

// Clé hors de SLOT.GET_ALL, que les mises à jour optimistes réécrivent ; `slotsUpdatedAt` la rafraîchit avec les créneaux.
export const useSlotConflictsQuery = (
  range: SlotDateRange | null,
  slotsUpdatedAt: number,
): PlanningConflict[] => {
  const { data, isPending, isError, error } = useQuery({
    queryKey: [SLOT.CONFLICTS, range?.from, range?.to, slotsUpdatedAt],
    queryFn: () => SlotApi.getConflicts(range as SlotDateRange),
    enabled: !!range && slotsUpdatedAt > 0,
    placeholderData: keepPreviousData,
    retry: 0,
  })

  useDataFetching({ isPending, isError, error })

  return data ?? NO_CONFLICTS
}

export const useSlotByIDQuery = (slotID: string, options = {}) => {
  const {
    data: slot,
    isPending,
    isError,
    error,
    refetch,
    isFetched,
  } = useQuery({
    queryKey: [SLOT.GET_BY_ID, slotID],
    queryFn: () => SlotApi.getByID(slotID),
    enabled: !!slotID,
    retry: 0,
    ...options,
  })

  useDataFetching({
    isPending,
    isError,
    error,
  })

  return { slot, isPending, isError, error, refetch, isFetched }
}

// * MUTATIONS

/**
 * Les créneaux sont cachés par fenêtre en plus de la liste complète : une mise
 * à jour optimiste doit toucher toutes les fenêtres chargées, pas la clé nue.
 */
const snapshotSlotCaches = (queryClient: QueryClient) =>
  snapshotForTenant(
    queryClient,
    ...queryClient
      .getQueriesData<Slot[]>({ queryKey: [SLOT.GET_ALL] })
      .map(([queryKey]) => queryKey),
  )

const updateSlotCaches = (
  queryClient: QueryClient,
  updater: (slots: Slot[] | undefined) => Slot[] | undefined,
) => {
  queryClient.setQueriesData<Slot[]>({ queryKey: [SLOT.GET_ALL] }, updater)
}

export const useSlotMutations = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const createSlot = useMutation({
    mutationKey: [SLOT.CREATE],
    mutationFn: SlotApi.create,
    onMutate: async (newSlot: CreateSlotParams) => {
      await queryClient.cancelQueries({ queryKey: [SLOT.GET_ALL] })

      const previousSlots = snapshotSlotCaches(queryClient)
      updateSlotCaches(queryClient, (oldSlots) => [
        ...(oldSlots ?? []),
        newSlot as unknown as Slot,
      ])

      return { previousSlots }
    },
    onSuccess: (slot) => {
      toast(
        slot.conflicts?.length
          ? conflictWarning(slot.conflicts)
          : {
              title: 'Créneau créé avec succès',
              severity: TOAST_SEVERITY.SUCCESS,
            },
      )
    },
    onError: (error, __, context) => {
      restoreForTenant(queryClient, context?.previousSlots)

      toast({
        title: 'Erreur lors de la création du créneau',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: [SLOT.GET_ALL] })
    },
  })

  const updateSlot = useMutation({
    mutationKey: [SLOT.UPDATE],
    mutationFn: SlotApi.update,
    onMutate: async (updatedSlot: UpdateSlotParams) => {
      await queryClient.cancelQueries({ queryKey: [SLOT.GET_ALL] })
      const previousSlots = snapshotSlotCaches(queryClient)
      updateSlotCaches(queryClient, (oldSlots) =>
        oldSlots?.map((slot) =>
          slot.id === updatedSlot.id ? { ...slot, ...updatedSlot } : slot,
        ),
      )

      await queryClient.cancelQueries({ queryKey: [SLOT.GET_BY_ID] })
      const previousSlot = snapshotForTenant(queryClient, [SLOT.GET_BY_ID])
      queryClient.setQueryData(
        [SLOT.GET_BY_ID, updatedSlot.id],
        (oldSlot: Slot) =>
          oldSlot ? { ...oldSlot, ...updatedSlot } : undefined,
      )

      return { previousSlots, previousSlot }
    },
    onSuccess: (slot) => {
      toast(
        slot.conflicts?.length
          ? conflictWarning(slot.conflicts)
          : {
              title: 'Créneau modifié avec succès',
              severity: TOAST_SEVERITY.SUCCESS,
            },
      )
    },
    onError: (error, __, context) => {
      restoreForTenant(queryClient, context?.previousSlots)
      restoreForTenant(queryClient, context?.previousSlot)

      toast({
        title: 'Erreur lors de la mise à jour du créneau',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: [SLOT.GET_ALL] })
      await queryClient.invalidateQueries({ queryKey: [SLOT.GET_BY_ID] })
    },
  })

  // ponytail: un PATCH par créneau, un endpoint groupé si les sélections dépassent la centaine.
  const archiveSlots = useMutation({
    mutationFn: ({ ids, archived }: { ids: string[]; archived: boolean }) => {
      const archivedAt = archived ? new Date().toISOString() : null
      return Promise.all(ids.map((id) => SlotApi.update({ id, archivedAt })))
    },
    // Restaurer (bouton « Annuler » compris) peut ramener un conflit ; archiver n'en crée jamais.
    onSuccess: (slots, { archived }) => {
      const conflicts = slots.flatMap((slot) => slot.conflicts ?? [])
      if (!archived && conflicts.length > 0) {
        toast(conflictWarning(conflicts))
      }
    },
    onError: (error) => {
      toast({
        title: 'Erreur lors de la suppression des créneaux',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: [SLOT.GET_ALL] })
    },
  })

  return { createSlot, updateSlot, archiveSlots }
}
