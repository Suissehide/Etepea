import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { useState } from 'react'

import { superAdminEstablishmentColumns } from '@/columns/superAdminEstablishment.column.tsx'
import CreateEstablishmentForm from '@/components/custom/popup/createEstablishmentForm.tsx'
import { Chiffre } from '@/components/custom/superAdmin/blocs.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import ReactTable from '@/components/table/reactTable.tsx'
import { Input } from '@/components/ui/input.tsx'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggleGroup.tsx'
import { useSuperAdminEstablishmentsQuery } from '@/queries/useSuperAdmin.ts'
import type { EstablishmentListItem } from '@/types/superAdmin.ts'

// « La liste, avec les colonnes de la décision
// 3.3 et les identifiants copiables ». Écran hors de tout tenant : voir
// `../super-admin.tsx`, le layout parent qui pose la seule garde
// (`isSuperAdmin`). Maquette 33a : pas de panneau, des chiffres d'ensemble, une recherche et un
// filtre par statut au-dessus du tableau.
export const Route = createFileRoute('/_authenticated/super-admin/')({
  component: SuperAdminEstablishmentsList,
})

type Statut = 'actifs' | 'desactives' | 'tous'

const garde = (statut: Statut, establishment: EstablishmentListItem) =>
  statut === 'tous' ||
  (statut === 'actifs') === (establishment.deactivatedAt === null)

const correspond = (recherche: string, establishment: EstablishmentListItem) =>
  !recherche ||
  establishment.name.toLocaleLowerCase('fr').includes(recherche) ||
  establishment.id.toLocaleLowerCase('fr').includes(recherche)

function ChiffresDEnsemble({
  establishments,
}: {
  establishments: EstablishmentListItem[]
}) {
  const actifs = establishments.filter((e) => e.deactivatedAt === null)
  const somme = (cle: 'accountCount' | 'patientCount') =>
    actifs.reduce((total, e) => total + e[cle], 0)
  const sansAdmin = actifs.filter((e) => e.principalAdmin === null).length
  return (
    <div className="flex flex-wrap gap-3">
      <Chiffre
        titre="Établissements actifs"
        valeur={actifs.length}
        detail={`sur ${establishments.length}`}
      />
      <Chiffre
        titre="Comptes"
        valeur={somme('accountCount')}
        detail="dans les établissements actifs"
      />
      <Chiffre
        titre="Patients suivis"
        valeur={somme('patientCount')}
        detail="dans les établissements actifs"
      />
      <Chiffre
        titre="Sans administrateur"
        valeur={sansAdmin}
        detail={sansAdmin ? 'à corriger' : 'tous en ont un'}
        ambre={sansAdmin > 0}
      />
    </div>
  )
}

function SuperAdminEstablishmentsList() {
  const navigate = useNavigate()
  const { establishments, isPending, error } =
    useSuperAdminEstablishmentsQuery()
  const [recherche, setRecherche] = useState('')
  const [statut, setStatut] = useState<Statut>('actifs')
  const filtre = recherche.trim().toLocaleLowerCase('fr')
  const lignes = (establishments ?? []).filter(
    (e) => garde(statut, e) && correspond(filtre, e),
  )

  return (
    <DashboardLayout>
      <div className="flex-1 min-h-0 bg-background rounded-lg flex flex-col w-full gap-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h1 className="h-9 flex items-center text-text-dark text-xl font-semibold">
            Établissements
          </h1>
          <CreateEstablishmentForm />
        </div>

        {establishments && (
          <ChiffresDEnsemble establishments={establishments} />
        )}

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-72">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-light"
            />
            <Input
              aria-label="Rechercher un établissement"
              placeholder="Nom ou identifiant…"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              className="pl-9"
            />
          </div>
          <ToggleGroup
            aria-label="Établissements à afficher"
            value={statut}
            // Radix laisse désélectionner l'item actif : on ignore la valeur vide.
            onValueChange={(valeur) => valeur && setStatut(valeur as Statut)}
          >
            <ToggleGroupItem value="actifs">Actifs</ToggleGroupItem>
            <ToggleGroupItem value="desactives">Désactivés</ToggleGroupItem>
            <ToggleGroupItem value="tous">Tous</ToggleGroupItem>
          </ToggleGroup>
        </div>

        {/* Une erreur de chargement
        rendait un tableau vide, indiscernable d'un « aucun établissement »
        réel (`establishments ?? []` retombe sur le même tableau vide dans
        les deux cas). L'erreur est désormais affichée à part, avant même
        d'atteindre `ReactTable` — qui garde la distinction chargement/vide
        qu'il tenait déjà correctement pour ces deux-là. */}
        {error ? (
          <p className="text-sm text-destructive">
            Impossible de charger les établissements. Réessayez plus tard.
          </p>
        ) : (
          <ReactTable<EstablishmentListItem>
            data={lignes}
            columns={superAdminEstablishmentColumns}
            filterId="super-admin-establishments"
            isLoading={isPending}
            onRowClick={(row) =>
              navigate({
                to: '/super-admin/$establishmentId',
                params: { establishmentId: row.id },
              })
            }
          />
        )}
      </div>
    </DashboardLayout>
  )
}
