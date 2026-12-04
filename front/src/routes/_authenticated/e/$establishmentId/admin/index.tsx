import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import dayjs from 'dayjs'
import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'

import CreateMemberAccountForm from '@/components/custom/popup/createMemberAccountForm.tsx'
import CreateServiceForm from '@/components/custom/popup/createServiceForm.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { Pastille } from '@/components/rail.tsx'
import { PLATFORM_ACTIVITY_ACTION_LABELS } from '@/constants/superAdminAccessLog.constant.ts'
import { useActivityLogsQuery } from '@/queries/useActivityLog.ts'
import { useEstablishmentGrantsQuery } from '@/queries/useGrants.ts'
import { useMembersQuery } from '@/queries/useMembers.ts'
import { useServicesQuery } from '@/queries/useServices.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import type { ActivityLog } from '@/types/activityLog.ts'

// Résumé de l'établissement (maquette 30d) : chiffres, services, ce qui attend une action.
export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/admin/',
)({
  component: ResumeEtablissement,
})

type Cible =
  | '/e/$establishmentId/admin/services'
  | '/e/$establishmentId/admin/members'
  | '/e/$establishmentId/admin/grants'

function ResumeEtablissement() {
  const { establishmentId } = Route.useParams()
  const router = useRouter()
  const establishment = useAuthStore((state) =>
    state.user?.establishments.find((e) => e.id === establishmentId),
  )
  const { services } = useServicesQuery()
  const { members } = useMembersQuery()
  const { grants } = useEstablishmentGrantsQuery()
  const { data: journal } = useActivityLogsQuery({ page: 1, pageSize: 4 })

  const maintenant = dayjs()
  const dansSeptJours = maintenant.add(7, 'day')
  const actifs = services?.filter((s) => s.deactivatedAt === null)
  const enPoste = members?.filter((m) => m.user.deactivatedAt === null)
  const administrateurs = enPoste?.filter((m) => m.role === 'ADMIN').length
  const invites = enPoste?.filter((m) => m.user.invitationStatus !== null)
  const sansService = enPoste?.filter(
    (m) => m.role === 'MEMBER' && m.serviceMemberships.length === 0,
  )
  const accesEnCours = grants?.filter(
    (g) => g.revokedAt === null && maintenant.isBefore(g.expiresAt),
  )
  const expirent = accesEnCours?.filter((g) =>
    dansSeptJours.isAfter(g.expiresAt),
  )
  const membresDe = (serviceId: string) =>
    enPoste?.filter((m) =>
      m.serviceMemberships.some((a) => a.serviceId === serviceId),
    ).length

  const ouvrir = (serviceId: string) =>
    void router.navigate({
      to: '/e/$establishmentId/s/$serviceId/dashboard',
      params: { establishmentId, serviceId },
    })

  const aTraiter = [
    ...(expirent ?? []).map((g) => ({
      cle: g.id,
      couleur: 'bg-a-saisir',
      texte: `Accès temporaire de ${nomDe(g.grantedBy)} : expire ${dayjs(g.expiresAt).format('DD/MM')}`,
      action: 'Prolonger',
      to: '/e/$establishmentId/admin/grants' as Cible,
    })),
    ...(invites?.length
      ? [
          {
            cle: 'invitations',
            couleur: 'bg-primary',
            texte: `${pluriel(invites.length, 'invitation')} sans réponse`,
            action: 'Relancer',
            to: '/e/$establishmentId/admin/members' as Cible,
          },
        ]
      : []),
    ...(sansService?.length
      ? [
          {
            cle: 'sans-service',
            couleur: 'bg-text-light',
            texte: `${pluriel(sansService.length, 'membre')} sans service`,
            action: 'Affecter',
            to: '/e/$establishmentId/admin/members' as Cible,
          },
        ]
      : []),
  ]

  return (
    <DashboardLayout>
      <div className="flex-1 min-h-0 flex flex-col w-full gap-5 overflow-auto">
        <div className="flex items-center justify-between gap-3">
          <h1 className="h-9 flex items-center text-text-dark text-2xl font-bold">
            {establishment?.name ?? 'Établissement'}
          </h1>
          <div className="flex gap-2">
            <CreateMemberAccountForm variant="outline" />
            <CreateServiceForm />
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Chiffre
            titre="Services actifs"
            valeur={actifs?.length}
            detail={services && `sur ${pluriel(services.length, 'service')}`}
            to="/e/$establishmentId/admin/services"
          />
          <Chiffre
            titre="Membres"
            valeur={enPoste?.length}
            detail={
              administrateurs !== undefined &&
              `dont ${pluriel(administrateurs, 'administrateur')}`
            }
            to="/e/$establishmentId/admin/members"
          />
          <Chiffre
            titre="Accès temporaires"
            valeur={accesEnCours?.length}
            detail={
              expirent?.length
                ? `en cours, ${expirent.length} expire${expirent.length > 1 ? 'nt' : ''} cette semaine`
                : 'en cours'
            }
            ambre={(expirent?.length ?? 0) > 0}
            to="/e/$establishmentId/admin/grants"
          />
          <Chiffre
            titre="Invitations"
            valeur={invites?.length}
            detail="en attente de réponse"
            ambre={(invites?.length ?? 0) > 0}
            to="/e/$establishmentId/admin/members"
          />
        </div>

        <div className="flex flex-col lg:flex-row gap-5 items-start">
          <section className="flex-1 min-w-0 w-full rounded-lg border border-border">
            <h2 className="px-4 py-3 font-semibold text-text-dark">Services</h2>
            <table className="w-full text-sm">
              <thead className="bg-muted text-left text-text-light">
                <tr>
                  <th className="px-4 py-2 font-medium">Service</th>
                  <th className="px-4 py-2 font-medium">Membres</th>
                  <th className="px-4 py-2 font-medium">Statut</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {services?.map((service) => {
                  const actif = service.deactivatedAt === null
                  return (
                    <tr
                      key={service.id}
                      onClick={actif ? () => ouvrir(service.id) : undefined}
                      className={`border-t border-border ${
                        actif
                          ? 'cursor-pointer hover:bg-primary/5'
                          : 'text-text-light'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <span
                          className={`flex items-center gap-3 font-semibold ${actif ? 'text-text-dark' : 'opacity-60'}`}
                        >
                          <Pastille id={service.id} nom={service.name} />
                          {service.name}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {membresDe(service.id) ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs ${
                            actif
                              ? 'bg-green-100 text-green-800'
                              : 'bg-muted text-text-light'
                          }`}
                        >
                          {actif ? 'Actif' : 'Désactivé'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {actif && (
                          <Link
                            to="/e/$establishmentId/s/$serviceId/dashboard"
                            params={{ establishmentId, serviceId: service.id }}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Ouvrir ${service.name}`}
                            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                          >
                            Ouvrir <ArrowRight className="w-4 h-4" />
                          </Link>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>

          <div className="w-full lg:w-[330px] shrink-0 flex flex-col gap-5">
            {aTraiter.length > 0 && (
              <Encart titre="À traiter">
                <ul className="flex flex-col gap-3">
                  {aTraiter.map((point) => (
                    <li
                      key={point.cle}
                      className="flex items-start gap-2.5 text-sm"
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${point.couleur}`}
                      />
                      <span className="flex-1 text-text-dark">
                        {point.texte}
                      </span>
                      <Link
                        to={point.to}
                        params={{ establishmentId }}
                        className="font-semibold text-primary hover:underline"
                      >
                        {point.action}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Encart>
            )}
            <Encart
              titre="Activité récente"
              lien={
                <Link
                  to="/e/$establishmentId/admin/activity-log"
                  params={{ establishmentId }}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                >
                  Journal <ArrowRight className="w-4 h-4" />
                </Link>
              }
            >
              {journal?.data.length ? (
                <ul className="flex flex-col gap-2.5">
                  {journal.data.map((ligne) => (
                    <li key={ligne.id} className="flex gap-4 text-sm">
                      <span className="w-12 shrink-0 text-text-light">
                        {quand(ligne.createdAt)}
                      </span>
                      <span
                        className="text-text-dark line-clamp-2"
                        title={phrase(ligne)}
                      >
                        {phrase(ligne)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-text-light">Rien pour le moment.</p>
              )}
            </Encart>
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

const nomDe = (u: { firstName: string | null; lastName: string | null }) =>
  `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || 'un compte'

// Même lecture de l'heure que le journal (`activityLog.column.tsx`).
const quand = (date: string) => {
  const jour = dayjs.utc(date)
  if (jour.isSame(dayjs.utc(), 'day')) {
    return jour.format('HH:mm')
  }
  return jour.isSame(dayjs.utc().subtract(1, 'day'), 'day')
    ? 'hier'
    : jour.format('DD/MM')
}

const phrase = (ligne: ActivityLog) => {
  const auteur = nomDe({
    firstName: ligne.userFirstName,
    lastName: ligne.userLastName,
  })
  const action = PLATFORM_ACTIVITY_ACTION_LABELS[ligne.action] ?? ligne.action
  return `${auteur} : ${action}${ligne.detail ? ` (${ligne.detail})` : ''}`
}

function Chiffre({
  titre,
  valeur,
  detail,
  to,
  ambre = false,
}: {
  titre: string
  valeur: number | undefined
  detail: string | false | undefined
  to: Cible
  ambre?: boolean
}) {
  const { establishmentId } = Route.useParams()
  return (
    <Link
      to={to}
      params={{ establishmentId }}
      className={`rounded-lg border p-4 ${
        ambre
          ? 'border-a-saisir bg-a-saisir-fond text-a-saisir-texte hover:brightness-95'
          : 'border-border text-text-light hover:bg-primary/5'
      }`}
    >
      <p className="text-sm font-semibold">{titre}</p>
      <p className="text-3xl font-bold text-text-dark">{valeur ?? '—'}</p>
      <p className="text-sm">{detail || ' '}</p>
    </Link>
  )
}

function Encart({
  titre,
  lien,
  children,
}: {
  titre: string
  lien?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-lg border border-border p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-text-dark">{titre}</h2>
        {lien}
      </div>
      {children}
    </section>
  )
}
