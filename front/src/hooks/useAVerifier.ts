import { useQuery } from '@tanstack/react-query'
import { type LinkOptions, linkOptions } from '@tanstack/react-router'
import dayjs from 'dayjs'

import { EstablishmentGrantsApi } from '@/api/grants.api.ts'
import { MembersApi } from '@/api/members.api.ts'
import { ServicesApi } from '@/api/services.api.ts'
import {
  GRANT_ESTABLISHMENT,
  MEMBER,
  SERVICE_ADMIN,
} from '@/constants/process.constant.ts'
import { useRolesByService } from '@/queries/useRoles.ts'

export type PointAVerifier = {
  cle: string
  couleur: string
  texte: string
  action: string
  lien: LinkOptions
}

export const pluriel = (n: number, mot: string) =>
  `${n} ${mot}${n > 1 ? 's' : ''}`

export const nomDe = (u: {
  firstName: string | null
  lastName: string | null
}) => `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || 'un compte'

// Contrôles de cohérence de l'établissement (MDS-60), lus dans les écrans d'administration
// existants : Résumé de l'établissement et pastille du menu Administration. `staleTime` évite de
// tout relire à chaque changement d'écran quand le rail s'en sert.
export const useAVerifier = (
  establishmentId: string,
  { enabled = true, staleTime }: { enabled?: boolean; staleTime?: number } = {},
): PointAVerifier[] => {
  const options = { retry: 0, enabled, staleTime }
  const { data: members } = useQuery({
    queryKey: [MEMBER.GET_ALL],
    queryFn: MembersApi.getAll,
    ...options,
  })
  const { data: services } = useQuery({
    queryKey: [SERVICE_ADMIN.GET_ALL],
    queryFn: ServicesApi.getAll,
    ...options,
  })
  const { data: grants } = useQuery({
    queryKey: [GRANT_ESTABLISHMENT.GET_ALL],
    queryFn: EstablishmentGrantsApi.getAll,
    ...options,
  })
  const actifs = (services ?? []).filter((s) => s.deactivatedAt === null)
  const rolesByService = useRolesByService(
    enabled ? actifs.map((s) => s.id) : [],
    staleTime,
  )

  if (!(members && services && grants)) {
    return []
  }

  const maintenant = dayjs()
  const enPoste = members.filter((m) => m.user.deactivatedAt === null)
  const admin = (
    to:
      | '/e/$establishmentId/admin/members'
      | '/e/$establishmentId/admin/grants',
  ) => linkOptions({ to, params: { establishmentId } })
  const membresDuService = (serviceId: string) =>
    linkOptions({
      to: '/e/$establishmentId/s/$serviceId/members',
      params: { establishmentId, serviceId },
    })
  const rolesDe = (serviceId: string, preset: string) =>
    new Set(
      (rolesByService[serviceId] ?? [])
        .filter((r) => r.preset === preset)
        .map((r) => r.id),
    )

  const points: PointAVerifier[] = []
  const ajouter = (
    n: number,
    point: Omit<PointAVerifier, 'texte'> & { texte: (n: number) => string },
  ) => {
    if (n > 0) {
      points.push({ ...point, texte: point.texte(n) })
    }
  }

  for (const g of grants) {
    const expire = dayjs(g.expiresAt)
    if (
      g.revokedAt === null &&
      maintenant.isBefore(expire) &&
      maintenant.add(7, 'day').isAfter(expire)
    ) {
      points.push({
        cle: `acces-${g.id}`,
        couleur: 'bg-a-saisir',
        texte: `Accès temporaire de ${nomDe(g.grantedBy)} : expire ${expire.format('DD/MM')}`,
        action: 'Prolonger',
        lien: admin('/e/$establishmentId/admin/grants'),
      })
    }
  }

  const administrateurs = enPoste.filter((m) => m.role === 'ADMIN').length
  ajouter(administrateurs === 1 ? 1 : 0, {
    cle: 'seul-admin',
    couleur: 'bg-a-saisir',
    texte: () => 'Un seul administrateur : personne pour débloquer son compte',
    action: 'Nommer',
    lien: admin('/e/$establishmentId/admin/members'),
  })

  for (const service of actifs) {
    // Rôles pas encore lus : on ne conclut rien plutôt que d'annoncer un faux manque.
    if (!rolesByService[service.id]?.length) {
      continue
    }
    const coordinateurs = rolesDe(service.id, 'COORDINATEUR')
    const intervenants = rolesDe(service.id, 'INTERVENANT')
    const affectations = enPoste.flatMap((m) =>
      m.serviceMemberships.filter((a) => a.serviceId === service.id),
    )
    ajouter(affectations.some((a) => coordinateurs.has(a.roleId)) ? 0 : 1, {
      cle: `sans-coordinateur-${service.id}`,
      couleur: 'bg-a-saisir',
      texte: () => `${service.name} : aucun coordinateur`,
      action: 'Nommer',
      lien: membresDuService(service.id),
    })
    ajouter(
      affectations.filter(
        (a) => intervenants.has(a.roleId) && a.soignantIds?.length === 0,
      ).length,
      {
        cle: `sans-soignant-${service.id}`,
        couleur: 'bg-primary',
        texte: (n) =>
          `${service.name} : ${pluriel(n, 'intervenant')} sans soignant rattaché`,
        action: 'Rattacher',
        lien: membresDuService(service.id),
      },
    )
  }

  const statut = (s: 'pending' | 'expired') =>
    enPoste.filter((m) => m.user.invitationStatus === s).length
  ajouter(statut('pending'), {
    cle: 'invitations',
    couleur: 'bg-primary',
    texte: (n) => `${pluriel(n, 'invitation')} sans réponse`,
    action: 'Relancer',
    lien: admin('/e/$establishmentId/admin/members'),
  })
  ajouter(statut('expired'), {
    cle: 'liens-expires',
    couleur: 'bg-primary',
    texte: (n) =>
      `${pluriel(n, "lien d'invitation")} expiré${n > 1 ? 's' : ''}`,
    action: 'Renvoyer',
    lien: admin('/e/$establishmentId/admin/members'),
  })
  ajouter(
    enPoste.filter(
      // Une invitation en attente est déjà comptée plus haut.
      (m) =>
        m.role === 'MEMBER' &&
        m.user.invitationStatus === null &&
        m.serviceMemberships.length === 0,
    ).length,
    {
      cle: 'sans-service',
      couleur: 'bg-text-light',
      texte: (n) => `${pluriel(n, 'membre')} sans service`,
      action: 'Affecter',
      lien: admin('/e/$establishmentId/admin/members'),
    },
  )
  ajouter(enPoste.filter((m) => m.user.dormant).length, {
    cle: 'inactifs',
    couleur: 'bg-text-light',
    texte: (n) =>
      `${pluriel(n, 'compte')} sans connexion depuis plus de 6 mois`,
    action: 'Désactiver',
    lien: admin('/e/$establishmentId/admin/members'),
  })

  return points
}
