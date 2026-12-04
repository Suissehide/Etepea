import { createFileRoute, redirect } from '@tanstack/react-router'
import { useState } from 'react'

import DashboardLayout from '@/components/dashboard.layout.tsx'
import { Pastille } from '@/components/rail.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { can } from '@/hooks/useCan.ts'
import { useRenameEstablishment } from '@/queries/useServices.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import { resolveEstablishmentContext } from '@/utils/tenant-context.ts'

// Réglages de l'établissement (maquette 30d) : le renommage, sorti du Résumé.
export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/admin/settings',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveEstablishmentContext(context.authState.user, params)
    if (!can(tenant, 'establishment:rename')) {
      throw redirect({ to: '/e/$establishmentId/admin', params })
    }
  },
  component: ReglagesEtablissement,
})

function ReglagesEtablissement() {
  const { establishmentId } = Route.useParams()
  const establishment = useAuthStore((state) =>
    state.user?.establishments.find((e) => e.id === establishmentId),
  )
  return (
    <DashboardLayout>
      {/* Monté une fois l'établissement connu : le champ part du nom enregistré. */}
      {establishment && <Formulaire establishment={establishment} />}
    </DashboardLayout>
  )
}

function Formulaire({
  establishment,
}: {
  establishment: { id: string; name: string }
}) {
  const renommer = useRenameEstablishment()
  const [nom, setNom] = useState(establishment.name)
  const [erreur, setErreur] = useState<string | null>(null)

  return (
    <form
      className="max-w-[640px] flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (!nom.trim()) {
          setErreur('Le nom est nécessaire')
          return
        }
        setErreur(null)
        renommer.mutate({ id: establishment.id, name: nom.trim() })
      }}
    >
      <div>
        <p className="text-sm text-text-light">{establishment.name}</p>
        <h1 className="text-2xl font-bold text-foreground">
          Réglages de l'établissement
        </h1>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="nom-etablissement">Nom de l'établissement</Label>
        <Input
          id="nom-etablissement"
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          aria-invalid={erreur !== null}
        />
        {erreur ? (
          <p className="text-sm text-destructive">{erreur}</p>
        ) : (
          <p className="text-sm text-text-light">
            Affiché dans le badge, les en-têtes et les documents des services.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm text-text-light leading-none">Badge</p>
        <div className="flex items-center gap-3">
          <Pastille
            id={establishment.id}
            nom={nom || establishment.name}
            className="w-11 h-11 text-[15px] rounded-xl"
          />
          <p className="text-sm text-text-light">
            Initiales tirées du nom, mises à jour à l'enregistrement.
          </p>
        </div>
      </div>
      <Button
        type="submit"
        className="self-start"
        isLoading={renommer.isPending}
      >
        Enregistrer
      </Button>
    </form>
  )
}
