import { Button } from '@etepea/ui/button'
import { Etiquette } from '@etepea/ui/etiquette'
import { Pastille } from '@etepea/ui/pastille'
import type { Features } from '@etepea/ui/table/features'
import { useQueryClient } from '@tanstack/react-query'
import { createColumnHelper } from '@tanstack/react-table'
import dayjs from 'dayjs'

import { CopyableId } from '../components/custom/copyableId.tsx'
import { useOuvrirDestination } from '../components/custom/destinations.tsx'
import { EtiquetteStatut } from '../components/custom/etiquetteStatut.tsx'
import CreateGrantForm from '../components/custom/popup/createGrantForm.tsx'
import { meQueryOptions } from '../queries/useMe.ts'
import { useAuthStore } from '../store/useAuthStore.ts'
import type { EstablishmentListItem } from '../types/superAdmin.ts'
import { accessibleDestinations } from '../utils/tenantContext.ts'

const columnHelper = createColumnHelper<Features, EstablishmentListItem>()

// Colonnes de la liste des établissements (maquette 33a), lues sur `establishmentListItemSchema`
// (voir `back/src/main/interfaces/http/fastify/schemas/establishment.schema.ts`) : l'identifiant
// copiable sous le nom, la date de création reste dans l'aperçu de la fiche.
export const superAdminEstablishmentColumns = [
  columnHelper.accessor('name', {
    header: 'Établissement',
    cell: ({ row }) => (
      <span className="flex items-center gap-2.5 min-w-0">
        <Pastille id={row.original.id} nom={row.original.name} />
        <span className="flex flex-col min-w-0">
          <span className="font-semibold text-text-dark truncate">
            {row.original.name}
          </span>
          <CopyableId value={row.original.id} />
        </span>
      </span>
    ),
  }),
  columnHelper.display({
    id: 'status',
    header: 'Statut',
    cell: ({ row }) => (
      <EtiquetteStatut deactivatedAt={row.original.deactivatedAt} />
    ),
  }),
  columnHelper.accessor('serviceCount', {
    header: 'Services',
  }),
  columnHelper.accessor('accountCount', {
    header: 'Comptes',
  }),
  columnHelper.accessor('patientCount', {
    header: 'Patients',
  }),
  columnHelper.display({
    id: 'principalAdmin',
    header: 'Administrateur principal',
    cell: ({ row }) => {
      const admin = row.original.principalAdmin
      if (!admin) {
        return <span className="text-a-saisir-texte">Aucun</span>
      }
      const name = [admin.firstName, admin.lastName].filter(Boolean).join(' ')
      return (
        <span className="flex flex-col">
          <span>{name || admin.email}</span>
          {name && (
            <span className="text-xs text-text-light">{admin.email}</span>
          )}
        </span>
      )
    },
  }),
  columnHelper.accessor('lastActivityAt', {
    header: 'Dernière activité',
    cell: (info) => {
      const value = info.getValue()
      return value ? dayjs.utc(value).format('DD/MM/YYYY HH:mm') : '—'
    },
  }),
  columnHelper.display({
    id: 'acces',
    header: 'Votre accès',
    cell: ({ row }) => <AccesCell establishmentId={row.original.id} />,
  }),
  columnHelper.display({
    id: 'action',
    header: '',
    size: 220,
    cell: ({ row }) => <ActionCell establishmentId={row.original.id} />,
  }),
]

// Navigation multi-tenant (2026-09-29) : ce que le super-admin a DEJA dans cet etablissement, et
// de quoi y entrer. Lu sur `/me` (le store), jamais sur la ligne : la liste ne dit rien du compte.
const AccesCell = ({ establishmentId }: { establishmentId: string }) => {
  const appartenance = useAuthStore((state) =>
    state.user?.establishments.find((e) => e.id === establishmentId),
  )
  if (!appartenance) {
    return <span className="text-text-light">—</span>
  }
  if (appartenance.origine === 'octroi') {
    return <Etiquette ton="temporaire">Accès temporaire</Etiquette>
  }
  return appartenance.role === 'ADMIN' ? 'Membre · Admin' : 'Membre'
}

const ActionCell = ({ establishmentId }: { establishmentId: string }) => {
  const membre = useAuthStore((state) =>
    state.user?.establishments.some((e) => e.id === establishmentId),
  )
  const ouvrirDestination = useOuvrirDestination()
  const queryClient = useQueryClient()
  // Relit `/me` avant d'entrer : juste apres un octroi, l'appartenance n'y est pas encore.
  const ouvrir = async () => {
    const user = await queryClient.fetchQuery({
      ...meQueryOptions,
      staleTime: 0,
    })
    useAuthStore.getState().update(user)
    const cible = accessibleDestinations(user).find(
      (d) => d.kind !== 'platform' && d.establishment.id === establishmentId,
    )
    if (cible) {
      ouvrirDestination(cible)
    }
  }
  return (
    // La ligne ouvre la fiche au clic : l'action ne doit pas la declencher aussi (les clics du
    // formulaire d'octroi, rendu en portail, remontent eux aussi par l'arbre React).
    // biome-ignore lint/a11y/noStaticElementInteractions: simple barriere de propagation
    // biome-ignore lint/a11y/useKeyWithClickEvents: idem
    <div onClick={(e) => e.stopPropagation()}>
      {membre ? (
        <Button variant="outline" size="sm" onClick={() => void ouvrir()}>
          Ouvrir
        </Button>
      ) : (
        <CreateGrantForm
          establishmentId={establishmentId}
          onGranted={() => void ouvrir()}
          trigger={
            <Button variant="default" size="sm">
              Ouvrir un accès temporaire
            </Button>
          }
        />
      )}
    </div>
  )
}
