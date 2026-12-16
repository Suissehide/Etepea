import { classeSurtitre } from '@etepea/ui/surtitre'
import { Link, useParams, useSearch } from '@tanstack/react-router'
import dayjs from 'dayjs'
import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'

import { useCan } from '@/hooks/useCan.ts'
import { useDiagnosticsByPatientQuery } from '@/queries/useDiagnosticEducatif.ts'
import { usePatientPortalQuery } from '@/queries/usePatientPortal.ts'
import {
  useServiceFieldCategoriesQuery,
  useServiceFieldsQuery,
} from '@/queries/useServiceField.ts'
import { useDiagnosticStore } from '@/store/useDiagnosticStore.ts'
import { formCategories } from '@/utils/builtInFields.ts'
import AddDiagnosticForm from '../popup/addDiagnosticForm.tsx'
import {
  type RechercheDuDossier,
  type RubriqueEspace,
  SECTIONS_DU_DOSSIER,
  type SectionDuDossier,
} from './dossier.ts'

const LIEN =
  'group flex items-center gap-2 rounded-lg px-3 py-1.5 text-text-dark outline-none hover:bg-muted focus-visible:bg-muted aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary'
const SOUS_LIEN = LIEN
// Trait vertical devant les sous-entrées d'une section dépliée.
const SOUS_LISTE = 'ml-4 flex flex-col border-l-2 border-border-dark pl-1'

const DEPLIABLES = new Set<SectionDuDossier>([
  'information',
  'diagnostic',
  'espace-patient',
])

type Params = { establishmentId: string; serviceId: string; patientID: string }

// L'état actif est calculé ici : celui du routeur, à recherche partielle, allumerait aussi l'entrée parente.
function LienDossier({
  params,
  search,
  actif,
  sous = false,
  children,
}: {
  params: Params
  search: RechercheDuDossier
  actif: boolean
  sous?: boolean
  children: ReactNode
}) {
  return (
    <Link
      activeOptions={{ exact: true, includeSearch: true }}
      aria-current={actif ? 'page' : undefined}
      className={sous ? SOUS_LIEN : LIEN}
      params={params}
      search={search}
      to="/e/$establishmentId/s/$serviceId/patient/$patientID"
    >
      {children}
    </Link>
  )
}

// Sous « Diagnostic éducatif » : les diagnostics du patient, en liste compacte (maquette 47d).
function Diagnostics({ params }: { params: Params }) {
  const { diagnostics } = useDiagnosticsByPatientQuery(params.patientID)
  const { selectedId, setSelectedId } = useDiagnosticStore()
  return (
    <div className={SOUS_LISTE}>
      {diagnostics?.map((d) => (
        <button
          aria-current={selectedId === d.id ? 'page' : undefined}
          className={`${SOUS_LIEN} cursor-pointer text-left`}
          key={d.id}
          onClick={() => setSelectedId(d.id)}
          type="button"
        >
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">
              {d.title ?? 'Sans titre'}
            </span>
            <span className="text-xs text-text-light group-aria-[current=page]:text-primary/80">
              {dayjs.utc(d.createdAt).format('DD/MM/YYYY')}
            </span>
          </span>
        </button>
      ))}
      <AddDiagnosticForm
        patientId={params.patientID}
        trigger={
          <button
            className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-left font-semibold text-primary text-sm outline-none hover:bg-muted focus-visible:bg-muted"
            type="button"
          >
            <Plus aria-hidden className="size-3.5" />
            Nouveau diagnostic
          </button>
        }
      />
    </div>
  )
}

// Sous « Informations » : les onglets de la fiche, réglés dans Réglages › Fiche patient.
function Categories({
  params,
  categorie,
}: {
  params: Params
  categorie?: string
}) {
  const { fields } = useServiceFieldsQuery()
  const { categories } = useServiceFieldCategoriesQuery()
  const onglets = formCategories(categories, fields, useCan('clinical:read'))
  const courant = onglets.some((c) => c.id === categorie)
    ? categorie
    : onglets[0]?.id
  return (
    <div className={SOUS_LISTE}>
      {onglets.map((c) => (
        <LienDossier
          actif={courant === c.id}
          key={c.id}
          params={params}
          search={{ section: 'information', categorie: c.id }}
          sous
        >
          <span className="flex-1 truncate text-sm font-medium">{c.label}</span>
        </LienDossier>
      ))}
    </div>
  )
}

// Sous « Espace patient » : ses rubriques, selon ce que l'espace contient.
function RubriquesEspace({
  params,
  rubrique,
}: {
  params: Params
  rubrique: RubriqueEspace
}) {
  const { data } = usePatientPortalQuery(params.patientID)
  const nonLus = data?.documents.filter((d) => !d.readAt).length ?? 0
  const rubriques: { cle: RubriqueEspace; label: string; note?: string }[] = [
    { cle: 'fiche', label: 'Fiche' },
    {
      cle: 'documents',
      label: 'Documents',
      note: nonLus > 0 ? `${nonLus} non lu${nonLus > 1 ? 's' : ''}` : undefined,
    },
    ...(data?.account ? [{ cle: 'activite' as const, label: 'Activité' }] : []),
  ]
  return (
    <div className={SOUS_LISTE}>
      {rubriques.map((r) => (
        <LienDossier
          actif={rubrique === r.cle}
          key={r.cle}
          params={params}
          search={{ section: 'espace-patient', rubrique: r.cle }}
          sous
        >
          <span className="flex-1 text-sm font-medium">{r.label}</span>
          {r.note && (
            <span className="text-xs text-text-light group-aria-[current=page]:text-primary/80">
              {r.note}
            </span>
          )}
        </LienDossier>
      ))}
    </div>
  )
}

// Le sommaire de la fiche patient, à la place des onglets (maquette 47c).
export function SommaireDossier() {
  const params = useParams({ strict: false }) as Partial<Params>
  const {
    section = 'overview',
    rubrique = 'fiche',
    categorie,
  } = useSearch({
    strict: false,
  }) as RechercheDuDossier
  const clinique = useCan('clinical:read')
  const { diagnostics } = useDiagnosticsByPatientQuery(params.patientID ?? '')
  if (!(params.establishmentId && params.serviceId && params.patientID)) {
    return null
  }
  const p = params as Params
  const visibles = SECTIONS_DU_DOSSIER.filter((s) => clinique || !s.clinique)

  return (
    <nav aria-label="Dossier du patient" className="flex flex-col">
      <p className={`px-3 pt-1 pb-1 ${classeSurtitre()}`}>Dossier</p>
      {visibles.map((s) => (
        <div className="flex flex-col" key={s.cle}>
          {DEPLIABLES.has(s.cle) && section === s.cle ? (
            // Entrée ouverte : un titre, c'est l'une de ses sous-rubriques qui porte la page.
            <p className="flex items-center gap-2 px-3 py-1.5 font-semibold text-foreground text-sm">
              {s.label}
            </p>
          ) : (
            <LienDossier
              actif={section === s.cle}
              params={p}
              search={s.cle === 'overview' ? {} : { section: s.cle }}
            >
              <span className="flex-1 text-sm font-medium">{s.label}</span>
              {s.cle === 'diagnostic' && (
                <span className="text-xs text-text-light">
                  {diagnostics?.length || ''}
                </span>
              )}
            </LienDossier>
          )}
          {s.cle === 'information' && section === 'information' && (
            <Categories categorie={categorie} params={p} />
          )}
          {s.cle === 'diagnostic' && section === 'diagnostic' && (
            <Diagnostics params={p} />
          )}
          {s.cle === 'espace-patient' && section === 'espace-patient' && (
            <RubriquesEspace params={p} rubrique={rubrique} />
          )}
        </div>
      ))}
    </nav>
  )
}
