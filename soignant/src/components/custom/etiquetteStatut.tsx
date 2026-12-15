import { Etiquette } from '@etepea/ui/etiquette'

import type { InvitationStatus } from '../../types/member.ts'

// Statut d'un compte ou d'un etablissement : actif, desactive, ou invite sans s'etre encore connecte.
export const EtiquetteStatut = ({
  deactivatedAt,
  invitationStatus = null,
}: {
  deactivatedAt: string | null
  invitationStatus?: InvitationStatus
}) => {
  if (deactivatedAt !== null) {
    return <Etiquette ton="neutre">Désactivé</Etiquette>
  }
  if (invitationStatus === 'pending') {
    return <Etiquette ton="alerte">Invitation en attente</Etiquette>
  }
  if (invitationStatus === 'expired') {
    return <Etiquette ton="danger">Invitation expirée</Etiquette>
  }
  return <Etiquette ton="succes">Actif</Etiquette>
}
