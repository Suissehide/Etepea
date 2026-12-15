import { Button } from '@etepea/ui/button'
import { Etiquette } from '@etepea/ui/etiquette'
import { Pastille } from '@etepea/ui/pastille'
import {
  PopoverContent,
  PopoverMenuItem,
  PopoverRoot,
  PopoverTrigger,
} from '@etepea/ui/popover'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import dayjs from 'dayjs'
import { ChevronDown, Crown, Users } from 'lucide-react'
import { useState } from 'react'

import { EtiquetteStatut } from '../../../components/custom/etiquetteStatut.tsx'
import { PLATFORM_ACTIVITY_ACTION_LABELS } from '../../../constants/superAdminAccessLog.constant.ts'
import { meQueryOptions } from '../../../queries/useMe.ts'
import {
  useSuperAdminEstablishmentActivityLogQuery,
  useSuperAdminSetPrincipalAdmin,
} from '../../../queries/useSuperAdmin.ts'
import { useAuthStore } from '../../../store/useAuthStore.ts'
import type {
  EstablishmentDetail,
  EstablishmentDetailMember,
} from '../../../types/superAdmin.ts'
import { CopyableId } from '../copyableId.tsx'
import CreateGrantForm from '../popup/createGrantForm.tsx'
import { Chiffre, Encart, nomComplet } from './blocs.tsx'

export const ROLE_ETABLISSEMENT: Record<string, string> = {
  ADMIN: 'Administrateur',
  MEMBER: 'Membre',
}

const date = (valeur: string) => dayjs.utc(valeur).format('DD/MM/YYYY')

const TABLE = 'w-full text-sm'
const TH =
  'text-left px-3 py-2 text-xs font-semibold text-text-light bg-[#f8fafc]'
const TD = 'px-3 py-2.5 border-t border-muted align-middle'

// Seul un ADMIN actif peut être désigné (même règle que le back).
const designables = (establishment: EstablishmentDetail) =>
  establishment.members.filter(
    (m) => m.role === 'ADMIN' && m.deactivatedAt === null,
  )

function ChoixAdministrateurPrincipal({
  establishment,
}: {
  establishment: EstablishmentDetail
}) {
  const [ouvert, setOuvert] = useState(false)
  const designer = useSuperAdminSetPrincipalAdmin()
  const candidats = designables(establishment)
  if (candidats.length < 2) {
    return null
  }
  return (
    <PopoverRoot open={ouvert} onOpenChange={setOuvert}>
      <PopoverTrigger asChild>
        <Button variant="link" size="sm" className="h-auto p-0 text-xs">
          Changer
          <ChevronDown aria-hidden="true" className="w-3 h-3" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        {candidats.map((membre) => (
          <PopoverMenuItem
            key={membre.id}
            ariaCurrent={membre.id === establishment.principalAdmin?.id}
            onClick={() => {
              setOuvert(false)
              designer.mutate({ id: establishment.id, userId: membre.id })
            }}
          >
            <span className="flex flex-col items-start">
              <span>{nomComplet(membre)}</span>
              <span className="text-xs text-text-light">{membre.email}</span>
            </span>
          </PopoverMenuItem>
        ))}
      </PopoverContent>
    </PopoverRoot>
  )
}

function CarteIdentite({
  establishment,
}: {
  establishment: EstablishmentDetail
}) {
  const admin = establishment.principalAdmin
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border px-4 py-3">
      <Pastille
        id={establishment.id}
        nom={establishment.name}
        className="w-10 h-10 text-sm rounded-lg"
      />
      <div className="flex flex-col gap-1 min-w-0">
        <p className="font-semibold text-text-dark">{establishment.name}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-light">
          <EtiquetteStatut deactivatedAt={establishment.deactivatedAt} />
          <CopyableId value={establishment.id} />
          <span>Créé le {date(establishment.createdAt)}</span>
        </div>
        <p className="flex flex-wrap items-center gap-x-2 text-sm">
          <span className="text-text-light">Administrateur principal :</span>
          {admin ? (
            <span className="font-medium text-text-dark">
              {nomComplet(admin)}
            </span>
          ) : (
            <span className="text-a-saisir-texte">aucun</span>
          )}
          <ChoixAdministrateurPrincipal establishment={establishment} />
        </p>
      </div>
    </div>
  )
}

function ActiviteRecente({ establishmentId }: { establishmentId: string }) {
  const { data } = useSuperAdminEstablishmentActivityLogQuery(establishmentId, {
    page: 1,
    pageSize: 5,
  })
  const lignes = data?.data ?? []
  return (
    <Encart
      titre="Activité récente"
      lien={
        <Link
          to="/super-admin/$establishmentId"
          params={{ establishmentId }}
          search={{ section: 'journal' }}
          className="text-xs font-semibold text-primary"
        >
          Journal →
        </Link>
      }
    >
      {lignes.length === 0 ? (
        <p className="text-sm text-text-light">Aucune activité</p>
      ) : (
        <ul className="flex flex-col">
          {lignes.map((ligne) => (
            <li
              key={ligne.id}
              className="flex gap-3 border-t border-muted py-2 text-sm"
            >
              <span className="w-20 shrink-0 text-text-light">
                {date(ligne.createdAt)}
              </span>
              <span className="min-w-0">
                {[ligne.userFirstName, ligne.userLastName]
                  .filter(Boolean)
                  .join(' ') || ligne.userID.slice(0, 8)}{' '}
                :{' '}
                {PLATFORM_ACTIVITY_ACTION_LABELS[ligne.action] ?? ligne.action}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Encart>
  )
}

function TableServices({
  establishment,
}: {
  establishment: EstablishmentDetail
}) {
  if (establishment.services.length === 0) {
    return <p className="text-sm text-text-light">Aucun service</p>
  }
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <table className={TABLE}>
        <thead>
          <tr>
            <th className={TH}>Service</th>
            <th className={TH}>Statut</th>
            <th className={TH}>Créé le</th>
          </tr>
        </thead>
        <tbody>
          {establishment.services.map((service) => (
            <tr key={service.id}>
              <td className={TD}>{service.name}</td>
              <td className={TD}>
                <EtiquetteStatut deactivatedAt={service.deactivatedAt} />
              </td>
              <td className={`${TD} text-text-light`}>
                {date(service.createdAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function SectionApercu({
  establishment,
}: {
  establishment: EstablishmentDetail
}) {
  const derniere = establishment.lastActivityAt
  return (
    <div className="flex flex-col gap-5">
      <CarteIdentite establishment={establishment} />
      <div className="flex flex-wrap gap-3">
        <Chiffre
          titre="Services"
          valeur={establishment.serviceCount}
          detail="actifs"
        />
        <Chiffre
          titre="Membres"
          valeur={establishment.accountCount}
          detail={`dont ${designables(establishment).length} administrateur(s)`}
        />
        <Chiffre
          titre="Patients"
          valeur={establishment.patientCount}
          detail="suivis"
        />
        <Chiffre
          titre="Dernière activité"
          valeur={derniere ? dayjs.utc(derniere).format('DD/MM') : '—'}
          detail={derniere ? dayjs.utc(derniere).format('HH:mm') : 'aucune'}
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Encart titre="Services">
          <TableServices establishment={establishment} />
        </Encart>
        <ActiviteRecente establishmentId={establishment.id} />
      </div>
    </div>
  )
}

export function SectionServices({
  establishment,
}: {
  establishment: EstablishmentDetail
}) {
  return <TableServices establishment={establishment} />
}

function ActionMembre({
  establishment,
  membre,
}: {
  establishment: EstablishmentDetail
  membre: EstablishmentDetailMember
}) {
  const designer = useSuperAdminSetPrincipalAdmin()
  if (membre.id === establishment.principalAdmin?.id) {
    return (
      <Etiquette ton="primaire">
        <Crown aria-hidden="true" className="w-3 h-3" />
        Administrateur principal
      </Etiquette>
    )
  }
  if (membre.role !== 'ADMIN' || membre.deactivatedAt !== null) {
    return null
  }
  return (
    <Button
      variant="outline"
      size="sm"
      isLoading={designer.isPending}
      onClick={() =>
        designer.mutate({ id: establishment.id, userId: membre.id })
      }
    >
      Désigner administrateur principal
    </Button>
  )
}

// Modifier les services ou retirer un membre passe par l'administration de l'établissement, donc par
// un accès (réel ou octroi) : le super-admin n'a pas de chemin d'écriture à part.
function GererMembres({ establishmentId }: { establishmentId: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const administre = useAuthStore((state) =>
    state.user?.establishments.some(
      (e) => e.id === establishmentId && e.role === 'ADMIN',
    ),
  )
  const ouvrir = () =>
    navigate({
      to: '/e/$establishmentId/admin/members',
      params: { establishmentId },
    })
  const bouton = (
    <Button variant="outline" size="sm">
      <Users className="w-4 h-4" />
      Modifier les services ou retirer un membre
    </Button>
  )
  if (administre) {
    return (
      <Button variant="outline" size="sm" onClick={() => void ouvrir()}>
        <Users className="w-4 h-4" />
        Modifier les services ou retirer un membre
      </Button>
    )
  }
  return (
    <CreateGrantForm
      establishmentId={establishmentId}
      trigger={bouton}
      onGranted={async () => {
        // Relit `/me` : juste après l'octroi, l'appartenance n'y est pas encore.
        useAuthStore
          .getState()
          .update(
            await queryClient.fetchQuery({ ...meQueryOptions, staleTime: 0 }),
          )
        await ouvrir()
      }}
    />
  )
}

export function SectionMembres({
  establishment,
}: {
  establishment: EstablishmentDetail
}) {
  if (establishment.members.length === 0) {
    return <p className="text-sm text-text-light">Aucun membre</p>
  }
  const nomService = new Map(establishment.services.map((s) => [s.id, s.name]))
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <GererMembres establishmentId={establishment.id} />
      </div>
      <div className="rounded-lg border border-border overflow-hidden">
        <table className={TABLE}>
          <thead>
            <tr>
              <th className={TH}>Membre</th>
              <th className={TH}>Rôle</th>
              <th className={TH}>Services</th>
              <th className={TH}>Statut</th>
              <th className={TH}>Rattaché le</th>
              <th className={TH}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {establishment.members.map((membre) => (
              <tr key={membre.id}>
                <td className={TD}>
                  <span className="flex flex-col">
                    <span className="font-medium text-text-dark">
                      {nomComplet(membre)}
                    </span>
                    <span className="text-xs text-text-light">
                      {membre.email}
                    </span>
                  </span>
                </td>
                <td className={TD}>
                  {ROLE_ETABLISSEMENT[membre.role] ?? membre.role}
                </td>
                <td className={TD}>
                  {membre.serviceIds.length === 0 ? (
                    <span className="text-text-light">Aucun service</span>
                  ) : (
                    membre.serviceIds
                      .map((id) => nomService.get(id) ?? id)
                      .join(', ')
                  )}
                </td>
                <td className={TD}>
                  <EtiquetteStatut
                    deactivatedAt={membre.deactivatedAt}
                    invitationStatus={
                      membre.lastLoginAt === null ? 'pending' : null
                    }
                  />
                </td>
                <td className={`${TD} text-text-light`}>
                  {date(membre.createdAt)}
                </td>
                <td className={`${TD} text-right`}>
                  <ActionMembre establishment={establishment} membre={membre} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
