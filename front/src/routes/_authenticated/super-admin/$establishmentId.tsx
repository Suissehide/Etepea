import { createFileRoute, useNavigate, useParams } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'

import { activityLogColumns } from '@/columns/activityLog.column.tsx'
import RenameEstablishmentForm from '@/components/custom/popup/renameEstablishmentForm.tsx'
import {
  PanneauEtablissement,
  SECTIONS_ETABLISSEMENT,
  type SectionEtablissement,
} from '@/components/custom/superAdmin/panneauEtablissement.tsx'
import {
  SectionApercu,
  SectionMembres,
  SectionServices,
} from '@/components/custom/superAdmin/sectionsEtablissement.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import ReactTable from '@/components/table/reactTable.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
  Popup,
  PopupBody,
  PopupContent,
  PopupFooter,
  PopupHeader,
  PopupTitle,
} from '@/components/ui/popup.tsx'
import { queryState } from '@/libs/queryState.ts'
import {
  useSuperAdminEstablishmentActivityLogQuery,
  useSuperAdminEstablishmentQuery,
  useSuperAdminRenameEstablishment,
  useSuperAdminSetEstablishmentDeactivated,
} from '@/queries/useSuperAdmin.ts'
import type { ActivityLog } from '@/types/activityLog.ts'

const TITRES: Record<SectionEtablissement, string> = {
  apercu: 'Aperçu',
  services: 'Services',
  membres: 'Membres',
  journal: "Journal d'activité",
}

// Pagination côté serveur du journal (2026-10-01) : il arrivait dans la réponse
// du détail, borné à 100 lignes, sans rien pour aller au-delà ni même pour
// savoir qu'il y avait un au-delà. Même taille de première page que les deux
// autres journaux du dépôt.
const PREMIERE_PAGE = { pageIndex: 0, pageSize: 25 }

// « Le détail d'un établissement — services,
// membres, journal, bouton d'octroi avec motif obligatoire et durée ».
// Écran hors de tout tenant : voir `../super-admin.tsx`.
// Maquette 33e : le panneau porte l'établissement et le sommaire de ses sections ; la section
// ouverte est dans l'URL (`?section=`), Aperçu par défaut.
export const Route = createFileRoute(
  '/_authenticated/super-admin/$establishmentId',
)({
  validateSearch: (
    search: Record<string, unknown>,
  ): { section?: SectionEtablissement } =>
    SECTIONS_ETABLISSEMENT.includes(search.section as SectionEtablissement)
      ? { section: search.section as SectionEtablissement }
      : {},
  component: SuperAdminEstablishmentDetail,
})

function SuperAdminEstablishmentDetail() {
  const navigate = useNavigate()
  const [renommer, setRenommer] = useState(false)
  const renameEstablishment = useSuperAdminRenameEstablishment()
  const [confirmerDesactivation, setConfirmerDesactivation] = useState(false)
  const setDeactivated = useSuperAdminSetEstablishmentDeactivated()
  const [pagination, setPagination] = useState(PREMIERE_PAGE)
  // Le paramètre de route DÉSIGNE l'établissement demandé : ce n'est
  // pas ici un tenant implicite, il n'est jamais posé dans le store
  // (`setContext`) ni utilisé par une fabrique d'URL de tenant — voir le
  // commentaire de tête de `super-admin.tsx`.
  const { establishmentId } = useParams({
    from: '/_authenticated/super-admin/$establishmentId',
  })
  const section = Route.useSearch().section ?? 'apercu'
  const { establishment, isPending, error } =
    useSuperAdminEstablishmentQuery(establishmentId)
  // Requête séparée du détail : changer de page ne relit ni les services, ni
  // les membres, ni les compteurs.
  const { data: journal, isPending: journalEnCours } =
    useSuperAdminEstablishmentActivityLogQuery(establishmentId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
    })

  // Avec `retry: 0`, une requête en
  // échec repasse `isPending` à `false` sans jamais poser `establishment` —
  // une garde `isPending || !establishment` restait donc vraie pour
  // toujours devant une vraie erreur (identifiant supprimé ou mal
  // recopié, back injoignable), affichant un « Chargement... » perpétuel
  // qui ne dit rien à l'appelant. `queryState` distingue les trois cas.
  const etat = queryState({
    isPending,
    error,
    hasData: establishment !== undefined,
  })

  if (etat === 'pending') {
    return (
      <DashboardLayout>
        <div className="flex-1 flex items-center justify-center text-text-light">
          Chargement...
        </div>
      </DashboardLayout>
    )
  }

  if (etat === 'error' || etat === 'empty' || !establishment) {
    return (
      <DashboardLayout>
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-text-light">
          <p>
            Impossible de charger cet établissement. Vérifiez l'identifiant ou
            réessayez.
          </p>
          <Button
            variant="outline"
            onClick={() => navigate({ to: '/super-admin' })}
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à la liste
          </Button>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout
      panneau={
        <PanneauEtablissement
          establishment={establishment}
          section={section}
          onRenommer={() => setRenommer(true)}
          onDesactiver={() => setConfirmerDesactivation(true)}
          onReactiver={() =>
            setDeactivated.mutate({ id: establishment.id, deactivated: false })
          }
        />
      }
    >
      <div className="flex-1 bg-background rounded-lg flex flex-col w-full gap-5">
        <div className="flex flex-col">
          <p className="text-sm text-text-light">{establishment.name}</p>
          <h1 className="text-xl font-semibold text-text-dark">
            {TITRES[section]}
          </h1>
        </div>

        <Popup
          modal={true}
          open={confirmerDesactivation}
          onOpenChange={setConfirmerDesactivation}
        >
          <PopupContent>
            <PopupHeader>
              <PopupTitle className="font-bold text-xl">
                Désactiver {establishment.name} ?
              </PopupTitle>
            </PopupHeader>
            <PopupBody>
              <p className="text-sm">
                Ses membres n'y auront plus accès. Les données sont conservées
                et l'établissement peut être réactivé à tout moment.
              </p>
            </PopupBody>
            <PopupFooter>
              <Button
                variant="outline"
                onClick={() => setConfirmerDesactivation(false)}
              >
                Annuler
              </Button>
              <Button
                variant="default"
                isLoading={setDeactivated.isPending}
                onClick={() =>
                  setDeactivated.mutate(
                    { id: establishment.id, deactivated: true },
                    { onSuccess: () => setConfirmerDesactivation(false) },
                  )
                }
              >
                Confirmer la désactivation
              </Button>
            </PopupFooter>
          </PopupContent>
        </Popup>

        <RenameEstablishmentForm
          establishment={renommer ? establishment : null}
          onClose={() => setRenommer(false)}
          rename={renameEstablishment}
        />

        {section === 'apercu' && (
          <SectionApercu establishment={establishment} />
        )}
        {section === 'services' && (
          <SectionServices establishment={establishment} />
        )}
        {section === 'membres' && (
          <SectionMembres establishment={establishment} />
        )}

        {section === 'journal' && (
          <section className="flex-1 min-h-0 flex flex-col">
            <ReactTable<ActivityLog>
              data={journal?.data ?? []}
              columns={activityLogColumns}
              serverPagination={{
                ...pagination,
                rowCount: journal?.total ?? 0,
                onChange: setPagination,
              }}
              filterId="super-admin-establishment-activity-log"
              isLoading={journalEnCours}
            />
          </section>
        )}
      </div>
    </DashboardLayout>
  )
}
