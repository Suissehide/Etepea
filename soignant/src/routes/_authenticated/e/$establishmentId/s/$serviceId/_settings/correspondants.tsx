import { Button } from '@etepea/ui/button'
import { cn } from '@etepea/ui/cn'
import { Input } from '@etepea/ui/input'
import { Page, PageEntete } from '@etepea/ui/page'
import { Tag } from '@etepea/ui/tag'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { Check, Plus, Search, X } from 'lucide-react'
import { useState } from 'react'

import {
  ChampsCorrespondant,
  NouveauCorrespondant,
  PastilleCorrespondant,
  valeursDe,
} from '@/components/custom/Correspondant/correspondant.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { VueSupprimesToggle } from '@/components/settings/vueSupprimesToggle.tsx'
import { can } from '@/hooks/useCan.ts'
import {
  useCorrespondantMutations,
  useCorrespondantsQuery,
  usePatientsDuCorrespondantQuery,
} from '@/queries/useCorrespondant.ts'
import type { Correspondant } from '@/types/correspondant.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'

export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/_settings/correspondants',
)({
  validateSearch: (search: Record<string, unknown>): { id?: string } =>
    typeof search.id === 'string' ? { id: search.id } : {},
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'diagnostic-templates:write')) {
      throw redirect({ to: '/e/$establishmentId/s/$serviceId/agenda', params })
    }
  },
  component: CorrespondantsSettings,
})

const normaliser = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Les trois spécialités les plus représentées deviennent des filtres, le reste « Autres ».
const filtresDe = (liste: Correspondant[]) => {
  const parSpecialite = new Map<string, number>()
  for (const c of liste) {
    if (c.specialty) {
      parSpecialite.set(c.specialty, (parSpecialite.get(c.specialty) ?? 0) + 1)
    }
  }
  return [...parSpecialite.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([s]) => s)
}

function CorrespondantsSettings() {
  const { id } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [archives, setArchives] = useState(false)
  const [q, setQ] = useState('')
  const [filtre, setFiltre] = useState<string | null>(null)
  const [nouveau, setNouveau] = useState(false)
  const { correspondants } = useCorrespondantsQuery(archives)
  const { modifier } = useCorrespondantMutations()

  const principales = filtresDe(correspondants)
  const visibles = correspondants
    .filter(
      (c) =>
        !q ||
        normaliser(
          [c.name, c.specialty, c.address, c.rpps].filter(Boolean).join(' '),
        ).includes(normaliser(q)),
    )
    .filter((c) =>
      filtre === null
        ? true
        : filtre === 'autres'
          ? !(c.specialty && principales.includes(c.specialty))
          : c.specialty === filtre,
    )
  const choisi = correspondants.find((c) => c.id === id)
  const choisir = (cible?: string) =>
    navigate({ search: cible ? { id: cible } : {}, replace: true })

  const puces: { cle: string | null; label: string; n: number }[] = [
    { cle: null, label: 'Tous', n: correspondants.length },
    ...principales.map((s) => ({
      cle: s,
      label: s,
      n: correspondants.filter((c) => c.specialty === s).length,
    })),
  ]
  const autres = correspondants.filter(
    (c) => !(c.specialty && principales.includes(c.specialty)),
  ).length
  if (principales.length > 0 && autres > 0) {
    puces.push({ cle: 'autres', label: 'Autres', n: autres })
  }

  return (
    <DashboardLayout>
      <Page>
        <PageEntete titre="Correspondants">
          <div className="flex items-center gap-2">
            <VueSupprimesToggle
              showDeleted={archives}
              onShowDeletedChange={(v) => {
                setArchives(v)
                choisir()
              }}
              libelles={['Actifs', 'Archivés']}
              label="Correspondants à afficher"
            />
            <Button onClick={() => setNouveau(true)}>
              <Plus aria-hidden className="size-4" />
              Ajouter un correspondant
            </Button>
          </div>
        </PageEntete>
        <p className="text-sm text-text-light">
          Les médecins et professionnels à qui le service écrit. Saisis une
          fois, proposés dans tous les dossiers et les courriers.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-80">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-text-light"
            />
            <Input
              aria-label="Rechercher un correspondant"
              placeholder="Nom, spécialité, ville ou RPPS"
              className="pl-8"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          {puces.map((p) => (
            <button
              key={p.cle ?? 'tous'}
              type="button"
              aria-pressed={filtre === p.cle}
              onClick={() => setFiltre(p.cle)}
              className={cn(
                'cursor-pointer rounded-full px-3 py-1 text-sm',
                filtre === p.cle
                  ? 'bg-primary/10 font-semibold text-primary'
                  : 'border border-border text-foreground hover:bg-muted',
              )}
            >
              {p.label} · {p.n}
            </button>
          ))}
        </div>

        <div className="flex min-h-0 flex-1 gap-4">
          <div className="min-w-0 max-h-full flex-1 self-start overflow-y-auto rounded-lg border border-border bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-text-light">
                  <th className="px-4 py-2.5 font-semibold">Correspondant</th>
                  <th className="px-4 py-2.5 font-semibold">Adresse</th>
                  <th className="px-4 py-2.5 font-semibold">Dossiers</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((c) => (
                  <tr
                    key={c.id}
                    aria-selected={c.id === id}
                    onClick={() => choisir(c.id)}
                    className={cn(
                      'cursor-pointer border-t border-border hover:bg-card',
                      c.id === id &&
                        'bg-primary/5 shadow-[inset_3px_0_0] shadow-primary',
                    )}
                  >
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        className="flex cursor-pointer items-center gap-2.5 text-left"
                        onClick={() => choisir(c.id)}
                      >
                        <PastilleCorrespondant specialty={c.specialty} />
                        <span>
                          <span className="block font-semibold">{c.name}</span>
                          <span className="block text-xs text-text-light">
                            {c.specialty}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="block">{c.address}</span>
                      {c.mssante ? (
                        <Tag ton="succes">MSSanté</Tag>
                      ) : (
                        <Tag>Pas de MSSanté</Tag>
                      )}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {c.patientCount}{' '}
                      {c.patientCount > 1 ? 'patients' : 'patient'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibles.length === 0 && (
              <p className="px-4 py-6 text-sm text-text-light">
                {archives
                  ? 'Aucun correspondant archivé.'
                  : q || filtre
                    ? 'Aucun correspondant ne correspond.'
                    : 'Aucun correspondant : ajoutez les médecins avec qui le service travaille.'}
              </p>
            )}
          </div>

          {choisi && (
            <FicheCorrespondant
              key={choisi.id}
              correspondant={choisi}
              onFermer={() => choisir()}
              onArchiver={(archived) =>
                modifier.mutate(
                  { id: choisi.id, archived },
                  { onSuccess: () => choisir() },
                )
              }
            />
          )}
        </div>
      </Page>
      <NouveauCorrespondant
        open={nouveau}
        onOpenChange={setNouveau}
        nomInitial={q}
        onCree={(c) => {
          setArchives(false)
          choisir(c.id)
        }}
      />
    </DashboardLayout>
  )
}

// Fiche à droite : chaque champ s'enregistre en quittant la saisie.
function FicheCorrespondant({
  correspondant,
  onFermer,
  onArchiver,
}: {
  correspondant: Correspondant
  onFermer: () => void
  onArchiver: (archived: boolean) => void
}) {
  const { modifier } = useCorrespondantMutations()
  const [valeurs, setValeurs] = useState(valeursDe(correspondant))
  const [enregistre, setEnregistre] = useState(false)
  const patients = usePatientsDuCorrespondantQuery(correspondant.id)
  const [tous, setTous] = useState(false)

  const enregistrer = (cle: keyof typeof valeurs) => {
    const valeur = valeurs[cle]?.trim() ?? ''
    if (valeur === (correspondant[cle] ?? '')) {
      return
    }
    if (cle === 'name' && !valeur) {
      setValeurs((v) => ({ ...v, name: correspondant.name }))
      return
    }
    modifier.mutate(
      { id: correspondant.id, [cle]: valeur || null },
      { onSuccess: () => setEnregistre(true) },
    )
  }

  return (
    <aside
      aria-label={`Fiche de ${correspondant.name}`}
      className="flex w-96 shrink-0 flex-col gap-4 self-start overflow-y-auto rounded-lg border border-border bg-white p-4"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{correspondant.name}</h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Fermer la fiche"
          onClick={onFermer}
        >
          <X aria-hidden className="size-4" />
        </Button>
      </div>
      <ChampsCorrespondant
        idPrefix="fiche-correspondant"
        valeurs={valeurs}
        onChange={(cle, v) => setValeurs((p) => ({ ...p, [cle]: v }))}
        onBlur={enregistrer}
      />
      <div className="border-t border-border pt-3">
        <h3 className="mb-1.5 text-sm font-semibold">
          {patients.length === 0
            ? 'Aucun dossier'
            : `${patients.length} ${patients.length > 1 ? 'dossiers' : 'dossier'}`}
        </h3>
        <ul className="flex flex-col gap-1 text-sm">
          {(tous ? patients : patients.slice(0, 5)).map((p) => (
            <li key={p.patientId}>
              {p.lastName.toUpperCase()} {p.firstName}
              {(p.isTreatingPhysician || p.role) && (
                <span className="text-text-light">
                  {' '}
                  · {p.isTreatingPhysician ? 'médecin traitant' : p.role}
                </span>
              )}
            </li>
          ))}
        </ul>
        {!tous && patients.length > 5 && (
          <button
            type="button"
            onClick={() => setTous(true)}
            className="mt-1 cursor-pointer text-sm font-semibold text-primary"
          >
            Voir les {patients.length - 5} autres
          </button>
        )}
      </div>
      <div className="flex items-center justify-between">
        {correspondant.archivedAt ? (
          <Button variant="outline" size="sm" onClick={() => onArchiver(false)}>
            Restaurer
          </Button>
        ) : (
          <Button
            variant="destructive-outline"
            size="sm"
            onClick={() => onArchiver(true)}
          >
            Archiver
          </Button>
        )}
        {enregistre && (
          <span className="flex items-center gap-1.5 text-sm text-text-light">
            <Check aria-hidden className="size-4 text-green-600" />
            Enregistré
          </span>
        )}
      </div>
    </aside>
  )
}
