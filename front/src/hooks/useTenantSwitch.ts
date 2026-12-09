import type { QueryKey } from '@tanstack/react-query'
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { switchScopedStorageContext } from '@/store/scopedStorage.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import { useDashboardFilterStore } from '@/store/useDashboardFilterStore.ts'
import { useDiagnosticStore } from '@/store/useDiagnosticStore.ts'
import { useDiagnosticTemplateStore } from '@/store/useDiagnosticTemplateStore.ts'
import { usePathwayTemplateEditStore } from '@/store/usePathwayTemplateEditStore.ts'
import { usePlanningStore } from '@/store/usePlanningStore.ts'
import { useSoignantStore } from '@/store/useSoignantStore.ts'
import type { TenantContext } from '@/types/auth.ts'

// Le client de requetes est construit ici, et non dans `main.tsx`, parce
// qu'il en faut un NEUF a chaque changement de contexte : les options doivent
// donc vivre dans une fabrique, pas dans une constante de module.
export const createTenantQueryClient = (): QueryClient =>
  new QueryClient({
    queryCache: new QueryCache({
      onError: (error: unknown) => {
        console.error('Query cache: ', JSON.stringify(error))
      },
    }),
    mutationCache: new MutationCache({
      onError: (error: unknown) => {
        console.error('Mutation cache: ', JSON.stringify(error))
      },
    }),
  })

// Identifie le couple etablissement/service. Le separateur est toujours
// present, donc « pas de service » (`e1/`, sous le layout d'administration
// d'etablissement) ne peut pas etre confondu avec un service reel : aucun
// identifiant n'est vide. L'absence complete de contexte (chaine vide) reste
// distincte des deux.
export const tenantKey = (context: TenantContext | null): string =>
  context === null
    ? ''
    : `${context.establishmentId}/${context.serviceId ?? ''}`

// Lu a l'appel, jamais capture au chargement du module : sert aux ecritures
// differees, qui doivent renoncer si le contexte a change depuis qu'elles ont
// ete programmees.
export const currentTenantKey = (): string =>
  tenantKey(useAuthStore.getState().context)

// Photo du cache prise avec le couple du moment, pour restaurer après une mutation optimiste en échec.
// La donnée reste dans la fermeture : seule `reposer`, qui porte la garde de couple, peut la réécrire.
export type TenantSnapshot = {
  readonly reposer: (client: QueryClient) => void
}

export const snapshotForTenant = (
  client: QueryClient,
  ...keys: QueryKey[]
): TenantSnapshot => {
  const tenant = currentTenantKey()
  // Seule lecture directe du cache autorisee dans le front avec celle de
  // `useSlot.ts` (cf. `src/test/lecture-directe-du-cache.test.ts`).
  const entries = keys.map((key) => ({ key, data: client.getQueryData(key) }))

  return {
    reposer: (target: QueryClient) => {
      if (tenant !== currentTenantKey()) {
        return
      }
      for (const { key, data } of entries) {
        target.setQueryData(key, data)
      }
    },
  }
}

// Seul point de restauration ; renonce si le couple a changé depuis la photo. Une mutation en vol
// se rebranche sur le nouveau client et lit `onError` au règlement : sans cette garde, la liste du
// service précédent serait réécrite dans le nouveau. lecture-directe-du-cache.test.ts interdit de
// contourner ce point par `getQueryData`.
export const restoreForTenant = (
  client: QueryClient,
  snapshot: TenantSnapshot | undefined,
): void => {
  snapshot?.reposer(client)
}

// Stores en mémoire vive qui tiennent des données du service, dont le miroir `soignants`, non persisté :
// sans remise à zéro, les noms du service précédent restent affichés.
export const resetTenantStores = (): void => {
  useDiagnosticStore.getState().reset()
  useDiagnosticTemplateStore.getState().reset()
  usePathwayTemplateEditStore.getState().reset()
  useSoignantStore.getState().reset()
}

// `zustand/persist` ne relit le disque qu'au chargement : on bascule le tiroir puis on réhydrate,
// dans la même instruction synchrone que `resetTenantStores`, pour que rien n'écrive entre-temps
// dans le tiroir du nouveau service ni n'arrive après sa réponse.
export const rehydratePersistedStores = (): void => {
  switchScopedStorageContext()
  useSoignantStore.persist.rehydrate()
  useDashboardFilterStore.persist.rehydrate()
  usePlanningStore.persist.rehydrate()
}

// Appelee sur l'ancien client, une fois qu'il a ete remplace. Le vidage seul
// ne suffisait pas — quatre chemins d'ecriture differee le contournaient —
// mais il reste utile : il garantit que plus rien de l'ancien service n'est
// lisible, y compris par un observateur qui serait reste abonne a ce client.
export const resetOnTenantChange = async (
  previousClient: QueryClient,
): Promise<void> => {
  // Réhydrater avant de réinitialiser : `useSoignantStore.reset()` persiste tout l'état, et écrirait
  // sinon la valeur de l'ancien service sous la clé du nouveau.
  rehydratePersistedStores()

  // Les miroirs sont realimentes par un effet des que la requete du nouveau
  // service revient : remis a zero apres une frontiere asynchrone, un miroir
  // fraichement rempli serait vide, et l'effet ne se rejouerait pas (la
  // donnee de requete n'a pas change) — l'utilisateur resterait devant une
  // liste vide.
  resetTenantStores()

  // L'annulation precede le vidage : sans elle, une reponse en vol
  // reecrirait dans le cache qu'on vient de vider. Elle evite aussi de
  // laisser courir des requetes reseau devenues inutiles.
  await previousClient.cancelQueries()
  previousClient.clear()
}

type CurrentClient = {
  key: string
  client: QueryClient
  previous: QueryClient | null
}

// Un client de requêtes par couple : les écritures tardives (rollback optimiste, suppression différée,
// réponse en retard) tombent dans l'ancien client inerte au lieu de repeupler le nouveau. Adopté pendant
// le rendu, pas dans un effet, sinon un rendu avec l'ancien client suffirait à y ranger une réponse du
// nouveau service. Un écran non démonté garde l'ancien observateur : le démontage est fait par
// `remountDeps` des layouts de tenant (remontage.test.tsx tient les deux moitiés).
export const useTenantQueryClient = (
  initialClient: QueryClient,
): QueryClient => {
  const context = useAuthStore((state) => state.context)
  const key = tenantKey(context)

  const [current, setCurrent] = useState<CurrentClient>(() => ({
    key,
    client: initialClient,
    previous: null,
  }))

  if (current.key !== key) {
    // Forme fonctionnelle : en mode strict React rend deux fois, et la
    // seconde passe recoit l'etat deja ajuste — sans elle, un second client
    // serait construit pour rien.
    setCurrent((previousState) =>
      previousState.key === key
        ? previousState
        : {
            key,
            client: createTenantQueryClient(),
            previous: previousState.client,
          },
    )
  }

  useEffect(() => {
    if (current.previous) {
      void resetOnTenantChange(current.previous)
    }
  }, [current])

  return current.client
}
