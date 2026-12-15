import dayjs from 'dayjs'
import { Plus, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Select } from '@/components/ui/select.tsx'
import { useCan } from '@/hooks/useCan.ts'
import { educationDe, seancesParThematique } from '@/libs/education.ts'
import { cn } from '@/libs/utils.ts'
import {
  useCompetencesQuery,
  useEducationMutation,
} from '@/queries/useCompetence.ts'
import { usePatientServiceFileQuery } from '@/queries/usePatientServiceFile.ts'
import { usePatientSlotsQuery } from '@/queries/useSlot.ts'
import { useThematicQueries } from '@/queries/useThematic.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import {
  type Competence,
  DIMENSIONS,
  type Education,
  NIVEAU_LABEL,
  type Niveau,
  type Objectif,
  TEMPS_LABEL,
  type Temps,
} from '@/types/education.ts'
import type { Patient } from '@/types/patient.ts'

const NIVEAUX: Niveau[] = ['non_acquis', 'en_cours', 'acquis']
const TEMPS: Temps[] = ['entree', 'en_cours', 'fin']
const TON: Record<Niveau, string> = {
  non_acquis: 'bg-red-50 text-red-700 border-red-200',
  en_cours: 'bg-amber-50 text-amber-700 border-amber-200',
  acquis: 'bg-emerald-50 text-emerald-700 border-emerald-200',
}
const PRIORITES = [
  { value: 'haute', label: 'Priorité haute' },
  { value: 'moyenne', label: 'Priorité moyenne' },
  { value: 'basse', label: 'Priorité basse' },
]
const STATUTS = [
  { value: 'en_cours', label: 'En cours' },
  { value: 'atteint', label: 'Atteint' },
  { value: 'abandonne', label: 'Abandonné' },
]

const suivant = (n?: Niveau): Niveau | undefined =>
  n === undefined ? NIVEAUX[0] : NIVEAUX[NIVEAUX.indexOf(n) + 1]

export default function ObjectifsPatient({ patient }: { patient: Patient }) {
  const canWrite = useCan('clinical:write')
  const { serviceFile } = usePatientServiceFileQuery(patient.id)
  const { competences } = useCompetencesQuery()
  const { thematics } = useThematicQueries()
  const { slots } = usePatientSlotsQuery(patient.id)
  const user = useAuthStore((s) => s.user)
  const enregistrer = useEducationMutation(patient.id)

  const education = educationDe(serviceFile?.education)
  const seances = seancesParThematique(slots ?? [], patient.id)
  const nomThematique = new Map((thematics ?? []).map((t) => [t.id, t.name]))
  const auteur = [user?.firstName, user?.lastName].filter(Boolean).join(' ')
  const ecrire = (patch: Partial<Education>) =>
    enregistrer.mutate({ ...education, ...patch })

  const evaluer = (competenceId: string, temps: Temps) => {
    const actuelles = education.evaluations[competenceId] ?? {}
    const niveau = suivant(actuelles[temps]?.niveau)
    const { [temps]: _retire, ...autres } = actuelles
    ecrire({
      evaluations: {
        ...education.evaluations,
        [competenceId]: niveau
          ? {
              ...autres,
              [temps]: {
                niveau,
                date: dayjs().format('YYYY-MM-DD'),
                par: auteur || null,
              },
            }
          : autres,
      },
    })
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[3fr_2fr] gap-4 pb-4">
      <section className="bg-white border border-border rounded-lg p-4 flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Compétences</h2>
        {competences.length === 0 ? (
          <p className="text-sm text-text-light">
            Aucune compétence dans le référentiel du service (Réglages,
            Compétences).
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-text-light">
                <th className="font-medium pb-2">Compétence</th>
                {TEMPS.map((t) => (
                  <th key={t} className="font-medium pb-2 w-28">
                    {TEMPS_LABEL[t]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {competences.map((c) => (
                <LigneCompetence
                  key={c.id}
                  competence={c}
                  evaluations={education.evaluations[c.id] ?? {}}
                  details={detailsDe(c, nomThematique, seances)}
                  readOnly={!canWrite}
                  onEvaluer={(t) => evaluer(c.id, t)}
                />
              ))}
            </tbody>
          </table>
        )}
        <p className="text-xs text-text-light">
          Évaluation saisie par le soignant ; aucun score n'est calculé.
        </p>
      </section>

      <section className="bg-white border border-border rounded-lg p-4 flex flex-col gap-3 self-start">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Objectifs négociés</h2>
            <p className="text-xs text-text-light">
              Dits avec les mots du patient, lors du diagnostic.
            </p>
          </div>
          {canWrite && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                ecrire({
                  objectifs: [
                    ...education.objectifs,
                    {
                      id: `o_${Date.now().toString(36)}`,
                      texte: 'Nouvel objectif',
                      priorite: 'moyenne',
                      statut: 'en_cours',
                    },
                  ],
                })
              }
            >
              <Plus className="w-4 h-4" />
              Objectif
            </Button>
          )}
        </div>
        {education.objectifs.length === 0 && (
          <p className="text-sm text-text-light">Aucun objectif.</p>
        )}
        {education.objectifs.map((o) => (
          <CarteObjectif
            key={o.id}
            objectif={o}
            competences={competences}
            readOnly={!canWrite}
            onChange={(patch) =>
              ecrire({
                objectifs: education.objectifs.map((x) =>
                  x.id === o.id ? { ...x, ...patch } : x,
                ),
              })
            }
            onSupprimer={() =>
              ecrire({
                objectifs: education.objectifs.filter((x) => x.id !== o.id),
              })
            }
          />
        ))}
      </section>
    </div>
  )
}

const detailsDe = (
  c: Competence,
  nomThematique: Map<string, string>,
  seances: Map<string, { suivies: number }>,
) => {
  const dimension = DIMENSIONS.find((d) => d.value === c.dimension)?.label
  const thematiques = c.thematicIds.map((id) => {
    const n = seances.get(id)?.suivies ?? 0
    return `${nomThematique.get(id) ?? '?'}${n ? ` ×${n}` : ''}`
  })
  return [dimension, ...thematiques].join(' · ')
}

function LigneCompetence({
  competence,
  evaluations,
  details,
  readOnly,
  onEvaluer,
}: {
  competence: Competence
  evaluations: Education['evaluations'][string]
  details: string
  readOnly: boolean
  onEvaluer: (t: Temps) => void
}) {
  return (
    <tr>
      <td className="py-2 pr-2">
        <div>{competence.label}</div>
        <div className="text-xs text-text-light">{details}</div>
      </td>
      {TEMPS.map((t) => {
        const e = evaluations[t]
        const titre = e
          ? `${NIVEAU_LABEL[e.niveau]}, le ${dayjs(e.date).format('DD/MM/YYYY')}${e.par ? ` par ${e.par}` : ''}`
          : 'Non évalué'
        return (
          <td key={t} className="py-2 pr-2">
            <button
              type="button"
              disabled={readOnly}
              title={titre}
              aria-label={`${competence.label}, ${TEMPS_LABEL[t]} : ${titre}`}
              onClick={() => onEvaluer(t)}
              className={cn(
                'w-full rounded-md border px-2 py-1 text-xs text-left',
                e ? TON[e.niveau] : 'border-dashed text-text-light',
                !readOnly && 'cursor-pointer hover:border-primary',
              )}
            >
              {e ? NIVEAU_LABEL[e.niveau] : '—'}
            </button>
          </td>
        )
      })}
    </tr>
  )
}

function CarteObjectif({
  objectif,
  competences,
  readOnly,
  onChange,
  onSupprimer,
}: {
  objectif: Objectif
  competences: Competence[]
  readOnly: boolean
  onChange: (patch: Partial<Objectif>) => void
  onSupprimer: () => void
}) {
  const [texte, setTexte] = useState(objectif.texte)
  return (
    <div className="border border-border rounded-md p-3 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Input
          aria-label="Objectif, avec les mots du patient"
          value={texte}
          disabled={readOnly}
          onChange={(e) => setTexte(e.target.value)}
          onBlur={() =>
            texte.trim() && texte !== objectif.texte
              ? onChange({ texte: texte.trim() })
              : setTexte(objectif.texte)
          }
        />
        {!readOnly && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Supprimer l'objectif"
            onClick={onSupprimer}
          >
            <X className="w-4 h-4" />
          </Button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Select
          aria-label="Compétence liée"
          placeholder="Objectif libre"
          disabled={readOnly}
          options={competences.map((c) => ({ value: c.id, label: c.label }))}
          value={objectif.competenceId ?? ''}
          onValueChange={(v) => onChange({ competenceId: v || null })}
        />
        <Select
          aria-label="Statut"
          clearable={false}
          disabled={readOnly}
          options={STATUTS}
          value={objectif.statut}
          onValueChange={(v) => onChange({ statut: v as Objectif['statut'] })}
        />
        <Select
          aria-label="Priorité"
          clearable={false}
          disabled={readOnly}
          options={PRIORITES}
          value={objectif.priorite}
          onValueChange={(v) =>
            onChange({ priorite: v as Objectif['priorite'] })
          }
        />
        <Input
          type="date"
          aria-label="Échéance"
          disabled={readOnly}
          value={objectif.echeance ?? ''}
          onChange={(e) => onChange({ echeance: e.target.value || null })}
        />
      </div>
    </div>
  )
}
