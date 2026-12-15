import { Button } from '@etepea/ui/button'
import { Etiquette } from '@etepea/ui/etiquette'
import type { Features } from '@etepea/ui/table/features'
import { createColumnHelper } from '@tanstack/react-table'
import { Trash } from 'lucide-react'

import { CopyableId } from '../components/custom/copyableId.tsx'
import { EtiquetteStatut } from '../components/custom/etiquetteStatut.tsx'
import EditServiceMemberForm from '../components/custom/popup/editServiceMemberForm.tsx'
import { nomDuCompte } from '../components/custom/sheet/soignantSheet.tsx'
import type { ServiceMember } from '../types/serviceMember.ts'
import type { Soignant } from '../types/soignant.ts'
import { ResendInvitationButton } from './member.column.tsx'

const columnHelper = createColumnHelper<Features, ServiceMember>()

type ServiceMemberColumnOptions = {
  soignants: Soignant[]
  // L'identifiant du compte, pour le super-admin seulement (diagnostic, recoupement avec les
  // journaux de la plateforme).
  avecIdentifiant: boolean
  // Le compte connecte : le back refuse qu'un coordinateur se retrograde ou se retire lui-meme
  // (`assertOtherServiceMember`), l'ecran n'offre donc pas le geste.
  soiMeme: string | undefined
  onRemove: (member: ServiceMember) => void
  onResendAccess: (member: ServiceMember) => void
  isResending: (member: ServiceMember) => boolean
  // Aligne le rôle du membre sur le rôle par défaut de son soignant.
  onApplyDefaultRole: (member: ServiceMember, roleId: string) => void
  // Le rôle est inclus dans les droits du compte connecté (règle du back).
  attribuable: (roleId: string) => boolean
}

// Membres du service courant. Le role DANS CE SERVICE et le retrait du service se gerent ici par
// son coordinateur ; les comptes, le rattachement d'etablissement et les autres services restent
// a l'administration de l'etablissement, le soignant incarne sur l'ecran Soignants.
export const getServiceMemberColumns = ({
  soignants,
  avecIdentifiant,
  soiMeme,
  onRemove,
  onResendAccess,
  isResending,
  onApplyDefaultRole,
  attribuable,
}: ServiceMemberColumnOptions) => [
  ...(avecIdentifiant
    ? [
        columnHelper.display({
          id: 'accountId',
          header: 'Identifiant',
          cell: ({ row }) => <CopyableId value={row.original.user.id} />,
        }),
      ]
    : []),
  columnHelper.display({
    id: 'nom',
    header: 'Nom',
    cell: ({ row }) => nomDuCompte(row.original),
  }),
  columnHelper.display({
    id: 'email',
    header: 'Email',
    cell: ({ row }) => row.original.user.email,
  }),
  columnHelper.display({
    id: 'role',
    header: 'Rôle',
    cell: ({ row }) => {
      const membre = row.original
      const siens = soignants.filter((s) => membre.soignantIds.includes(s.id))
      // Écart seulement si aucun de ses soignants n'a ce rôle par défaut.
      const soignant = siens.some((s) => s.defaultRoleId === membre.role.id)
        ? undefined
        : siens.find((s) => s.defaultRoleId)
      const defaut = soignant?.defaultRoleId
      const ecart = soignant && defaut
      return (
        <div className="flex items-center gap-2">
          <Etiquette>{membre.role.name}</Etiquette>
          {ecart && (
            <>
              <Etiquette ton="alerte">
                Rôle différent de {soignant.name}
              </Etiquette>
              {membre.user.id !== soiMeme && attribuable(defaut) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onApplyDefaultRole(membre, defaut)}
                >
                  Appliquer le rôle par défaut
                </Button>
              )}
            </>
          )}
        </div>
      )
    },
  }),
  columnHelper.display({
    id: 'soignant',
    header: 'Soignant',
    cell: ({ row }) => {
      const noms = soignants
        .filter((s) => row.original.soignantIds.includes(s.id))
        .map((s) => s.name)
      return noms.length > 0 ? (
        noms.join(', ')
      ) : (
        <span className="text-text-light">—</span>
      )
    },
  }),
  columnHelper.display({
    id: 'statut',
    header: 'Statut',
    cell: ({ row }) => (
      <EtiquetteStatut
        deactivatedAt={row.original.user.deactivatedAt}
        invitationStatus={row.original.user.invitationStatus}
      />
    ),
  }),
  columnHelper.display({
    id: 'actions',
    header: '',
    size: 140,
    meta: { align: 'right' },
    cell: ({ row }) => {
      const membre = row.original
      if (membre.user.id === soiMeme) {
        return <span className="text-text-light">—</span>
      }
      return (
        <div className="flex justify-end gap-2">
          {membre.user.deactivatedAt === null && (
            <ResendInvitationButton
              resendableAt={membre.user.invitationResendableAt}
              onClick={() => onResendAccess(membre)}
              isLoading={isResending(membre)}
              label={
                membre.user.invitationStatus === null
                  ? "Renvoyer le lien de l'application par e-mail"
                  : "Renvoyer l'invitation"
              }
            />
          )}
          <EditServiceMemberForm member={membre} />
          <Button
            variant="outline"
            size="icon"
            onClick={() => onRemove(membre)}
            title="Retirer du service"
          >
            <Trash className="w-4 h-4 text-destructive" />
          </Button>
        </div>
      )
    },
  }),
]
