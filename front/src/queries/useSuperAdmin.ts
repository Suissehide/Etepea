import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { SuperAdminApi } from '../api/superAdmin.api.ts'
import { SUPER_ADMIN } from '../constants/process.constant.ts'
import { TOAST_SEVERITY } from '../constants/ui.constant.ts'
import { useDataFetching } from '../hooks/useDataFetching.ts'
import { useToast } from '../hooks/useToast.ts'
import type {
  CreateEstablishmentInput,
  CreateGrantInput,
} from '../types/superAdmin.ts'
import { meQueryOptions } from './useMe.ts'

// Hors tenant : ces écrans vivent sous le client du couple courant, qui peut être celui d'un compte
// précédent. C'est pourquoi `useLogout` vide le cache à la déconnexion.

// * QUERIES

export const useSuperAdminEstablishmentsQuery = () => {
  const {
    data: establishments,
    isPending,
    isError,
    error,
  } = useQuery({
    queryKey: [SUPER_ADMIN.GET_ALL_ESTABLISHMENTS],
    queryFn: SuperAdminApi.listEstablishments,
    retry: 0,
  })

  useDataFetching({ isPending, isError, error })

  return { establishments, isPending, error }
}

// L'id est la ressource demandée, pas un tenant implicite (exception déclarée dans conventions-tenant-api-queries.test.ts).
export const useSuperAdminEstablishmentQuery = (establishmentId: string) => {
  const {
    data: establishment,
    isPending,
    isError,
    error,
  } = useQuery({
    queryKey: [SUPER_ADMIN.GET_ESTABLISHMENT, establishmentId],
    queryFn: () => SuperAdminApi.getEstablishment(establishmentId),
    retry: 0,
  })

  useDataFetching({ isPending, isError, error })

  return { establishment, isPending, error }
}

// Le journal d'activité d'UN établissement, paginé (2026-10-01). Requête
// SÉPARÉE de `useSuperAdminEstablishmentQuery` : changer de page ne doit pas
// relire les services, les membres et les compteurs de l'établissement, que
// rien n'a bougés. `params` figure dans la clé — sans lui, changer de page ne
// changerait pas de requête.
export const useSuperAdminEstablishmentActivityLogQuery = (
  establishmentId: string,
  params: { page?: number; pageSize?: number } = {},
) => {
  const { data, isPending, isError, error } = useQuery({
    queryKey: [
      SUPER_ADMIN.GET_ESTABLISHMENT_ACTIVITY_LOG,
      establishmentId,
      params,
    ],
    queryFn: () =>
      SuperAdminApi.getEstablishmentActivityLog({ establishmentId, ...params }),
    retry: 0,
    // Changer de page garde la page précédente affichée jusqu'à l'arrivée de la
    // suivante, comme sur les deux autres journaux.
    placeholderData: keepPreviousData,
  })

  useDataFetching({ isPending, isError, error })

  return { data, isPending, error }
}

// * MUTATIONS

// Le jeton rendu ne vit que dans le cache des mutations, jamais dans une clé de requête. La liste invalidée ne le porte pas.
export const useSuperAdminCreateEstablishment = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  return useMutation({
    mutationKey: [SUPER_ADMIN.CREATE_ESTABLISHMENT],
    mutationFn: (input: CreateEstablishmentInput) =>
      SuperAdminApi.createEstablishment(input),
    onSuccess: () => {
      toast({ title: 'Établissement créé', severity: TOAST_SEVERITY.SUCCESS })
    },
    onError: (error) => {
      toast({
        title: "Erreur lors de la création de l'établissement",
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: [SUPER_ADMIN.GET_ALL_ESTABLISHMENTS],
      }),
  })
}

// Le nom figure aussi dans `/me` (bandeau, choix du contexte) : relu avec la liste et la fiche.
export const useSuperAdminRenameEstablishment = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  return useMutation({
    mutationKey: [SUPER_ADMIN.RENAME_ESTABLISHMENT],
    mutationFn: SuperAdminApi.renameEstablishment,
    onSuccess: () => {
      toast({
        title: 'Établissement renommé',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error) => {
      toast({
        title: "Erreur lors du renommage de l'établissement",
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: [SUPER_ADMIN.GET_ALL_ESTABLISHMENTS],
        }),
        queryClient.invalidateQueries({
          queryKey: [SUPER_ADMIN.GET_ESTABLISHMENT],
        }),
        queryClient.invalidateQueries({ queryKey: meQueryOptions.queryKey }),
      ]),
  })
}

export const useSuperAdminSetEstablishmentDeactivated = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  return useMutation({
    mutationKey: [SUPER_ADMIN.SET_ESTABLISHMENT_DEACTIVATED],
    mutationFn: SuperAdminApi.setEstablishmentDeactivated,
    onSuccess: (_, { deactivated }) => {
      toast({
        title: deactivated
          ? 'Établissement désactivé'
          : 'Établissement réactivé',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error) => {
      toast({
        title: "Erreur lors du changement de statut de l'établissement",
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: [SUPER_ADMIN.GET_ALL_ESTABLISHMENTS],
        }),
        queryClient.invalidateQueries({
          queryKey: [SUPER_ADMIN.GET_ESTABLISHMENT],
        }),
        queryClient.invalidateQueries({ queryKey: meQueryOptions.queryKey }),
      ]),
  })
}

export const useSuperAdminSetPrincipalAdmin = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  return useMutation({
    mutationKey: [SUPER_ADMIN.SET_PRINCIPAL_ADMIN],
    mutationFn: SuperAdminApi.setPrincipalAdmin,
    onSuccess: () => {
      toast({
        title: 'Administrateur principal désigné',
        severity: TOAST_SEVERITY.SUCCESS,
      })
    },
    onError: (error) => {
      toast({
        title: "Erreur lors de la désignation de l'administrateur principal",
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: [SUPER_ADMIN.GET_ALL_ESTABLISHMENTS],
        }),
        queryClient.invalidateQueries({
          queryKey: [SUPER_ADMIN.GET_ESTABLISHMENT],
        }),
      ]),
  })
}

// Recherche déclenchée par un envoi de formulaire, pas par un montage
// d'écran : une mutation plutôt qu'une requête, comme le reste des actions
// ponctuelles de ce module — aucune clé de cache à invalider ou à
// réutiliser.
export const useSuperAdminAccountSearch = () => {
  const { toast } = useToast()

  return useMutation({
    mutationKey: [SUPER_ADMIN.SEARCH_ACCOUNT],
    mutationFn: (email: string) => SuperAdminApi.searchAccount(email),
    onError: (error) => {
      toast({
        title: 'Compte introuvable',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
  })
}

// LE JETON RENDU NE DOIT JAMAIS ATTERRIR AILLEURS QU'À L'ÉCRAN : cette mutation ne l'écrit
// dans aucune clé de requête, aucun cache, aucune URL — son seul effet est de le renvoyer à l'appelant via
// `data`, tenu par React Query dans le cache des MUTATIONS (jamais
// atteignable par `getQueryData`/`getQueriesData`, qui ne lisent que le
// cache des requêtes). `users.tsx` l'affiche et rien de plus.
export const useSuperAdminReissueAccessLink = () => {
  const { toast } = useToast()

  return useMutation({
    mutationKey: [SUPER_ADMIN.REISSUE_ACCESS_LINK],
    mutationFn: (userId: string) => SuperAdminApi.reissueAccessLink(userId),
    onError: (error) => {
      toast({
        title: 'Impossible de réémettre le lien',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
  })
}

export const useSuperAdminDeleteUser = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  return useMutation({
    mutationKey: [SUPER_ADMIN.DELETE_USER],
    mutationFn: (userId: string) => SuperAdminApi.deleteUser(userId),
    onSuccess: () => {
      toast({ title: 'Compte supprimé', severity: TOAST_SEVERITY.SUCCESS })
    },
    onError: (error) => {
      toast({
        title: 'Impossible de supprimer le compte',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: [SUPER_ADMIN.GET_ALL_ESTABLISHMENTS],
        }),
        queryClient.invalidateQueries({
          queryKey: [SUPER_ADMIN.GET_ESTABLISHMENT],
        }),
      ]),
  })
}

export const useSuperAdminCreateGrant = () => {
  const { toast } = useToast()

  return useMutation({
    mutationKey: [SUPER_ADMIN.CREATE_GRANT],
    mutationFn: (input: CreateGrantInput) => SuperAdminApi.createGrant(input),
    onSuccess: () => {
      toast({ title: 'Octroi créé', severity: TOAST_SEVERITY.SUCCESS })
    },
    onError: (error) => {
      toast({
        title: "Erreur lors de l'octroi",
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
  })
}

export const useSuperAdminRevokeGrant = () => {
  const { toast } = useToast()

  return useMutation({
    mutationKey: [SUPER_ADMIN.REVOKE_GRANT],
    mutationFn: (id: string) => SuperAdminApi.revokeGrant(id),
    onSuccess: () => {
      toast({ title: 'Octroi révoqué', severity: TOAST_SEVERITY.SUCCESS })
    },
    onError: (error) => {
      toast({
        title: 'Erreur lors de la révocation',
        message: error.message,
        severity: TOAST_SEVERITY.ERROR,
      })
    },
  })
}
