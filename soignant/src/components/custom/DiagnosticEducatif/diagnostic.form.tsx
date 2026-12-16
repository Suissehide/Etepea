import { Button } from '@etepea/ui/button'
import { cn } from '@etepea/ui/cn'
import { Input } from '@etepea/ui/input'
import dayjs from 'dayjs'
import { Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import type {
  AnswerValue,
  DiagnosticAnswers,
  DiagnosticEducatif,
  DiagnosticEducatifTemplate,
  DiagnosticQuestion,
  DiagnosticSection,
} from '@/types/diagnosticEducatif.ts'
import { ConfirmDeleteForm } from '../popup/confirmDeleteForm.tsx'
import { groupesDe } from './modeleEditor.tsx'
import { QuestionField } from './questionField.tsx'

type Props = {
  diagnostic: DiagnosticEducatif
  template: DiagnosticEducatifTemplate | undefined
  readOnly: boolean
  onSave: (patch: { title?: string; answers?: DiagnosticAnswers }) => void
  savedAt: Date | null
  onDelete: () => void
}

const DELAI_ENREGISTREMENT = 800

export const estRepondu = (v: AnswerValue | undefined) =>
  v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)

// Questions affichées : actives, plus les retirées qui ont une réponse (grisées en fin de section).
export const questionsAffichees = (
  section: DiagnosticSection,
  answers: DiagnosticAnswers,
) => {
  const actives = section.archivedAt
    ? []
    : section.questions.filter((q) => !q.archivedAt)
  const retirees = section.questions.filter(
    (q) => (section.archivedAt || q.archivedAt) && estRepondu(answers[q.id]),
  )
  return { actives, retirees }
}

// Questions obligatoires encore sans réponse : le diagnostic les signale sans bloquer l'enregistrement.
export const obligatoiresSansReponse = (
  questions: DiagnosticQuestion[],
  a: DiagnosticAnswers,
) => questions.filter((q) => q.required && !estRepondu(a[q.id]))

const remplissage = (questions: DiagnosticQuestion[], a: DiagnosticAnswers) => {
  const faites = questions.filter((q) => estRepondu(a[q.id])).length
  if (faites === 0) {
    return 'vide'
  }
  return faites === questions.length ? 'plein' : 'partiel'
}

export function DiagnosticForm({
  diagnostic,
  template,
  readOnly,
  onSave,
  savedAt,
  onDelete,
}: Props) {
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [answers, setAnswers] = useState(diagnostic.answers)
  const [title, setTitle] = useState(diagnostic.title ?? '')
  const enAttente = useRef<DiagnosticAnswers>({})
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined)

  const vider = () => {
    clearTimeout(minuteur.current)
    if (Object.keys(enAttente.current).length) {
      onSave({ answers: enAttente.current })
      enAttente.current = {}
    }
  }
  const viderRef = useRef(vider)
  viderRef.current = vider
  // Enregistre ce qui reste en partant (changement de diagnostic ou d'onglet).
  useEffect(() => () => viderRef.current(), [])

  const repondre = (id: string, value: AnswerValue) => {
    setAnswers((prev) => ({ ...prev, [id]: value }))
    enAttente.current = { ...enAttente.current, [id]: value }
    clearTimeout(minuteur.current)
    minuteur.current = setTimeout(vider, DELAI_ENREGISTREMENT)
  }

  const sections = (template?.sections ?? [])
    .map((s) => ({ section: s, ...questionsAffichees(s, answers) }))
    .filter((x) => x.actives.length || x.retirees.length)
  const groupes = groupesDe(sections.map((x) => x.section))
  const parId = new Map(sections.map((x) => [x.section.id, x]))
  const remplies = sections.filter(
    (x) => remplissage(x.actives, answers) === 'plein',
  ).length
  const manquantes = new Set(
    obligatoiresSansReponse(
      sections.flatMap((x) => x.actives),
      answers,
    ).map((q) => q.id),
  )

  return (
    // La page défile au-dessus : le formulaire porte son propre défilement pour garder le sommaire visible.
    <div className="flex gap-4 h-[calc(100dvh-11rem)] min-h-96">
      <div className="flex-1 min-w-0 overflow-y-auto flex flex-col gap-6 pr-1">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-48">
            <Input
              aria-label="Titre du diagnostic"
              placeholder="Sans titre"
              className="font-medium"
              value={title}
              disabled={readOnly}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() =>
                title !== (diagnostic.title ?? '') && onSave({ title })
              }
            />
          </div>
          {manquantes.size > 0 && (
            <span className="text-xs font-medium text-destructive">
              {manquantes.size} question{manquantes.size > 1 ? 's' : ''}{' '}
              obligatoire{manquantes.size > 1 ? 's' : ''} sans réponse
            </span>
          )}
          <span className="text-xs text-text-light" aria-live="polite">
            {savedAt
              ? `Enregistré à ${dayjs(savedAt).format('HH:mm')}`
              : `Modèle : ${template?.name ?? 'introuvable'}`}
          </span>
          {!readOnly && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="w-3.5 h-3.5 text-destructive" />
              Supprimer
            </Button>
          )}
        </div>

        {groupes.map((groupe) => (
          <div
            key={`${groupe.nom}-${groupe.sections[0]?.id}`}
            className="flex flex-col gap-4"
          >
            {groupe.nom && (
              <h2 className="text-base font-semibold">{groupe.nom}</h2>
            )}
            {groupe.sections.map((s) => {
              const x = parId.get(s.id)
              return (
                x && (
                  <section
                    key={s.id}
                    id={`diag-section-${s.id}`}
                    className="bg-white border border-border rounded-lg p-4 flex flex-col gap-4 scroll-mt-2"
                  >
                    <h3 className="text-sm font-semibold">{s.label}</h3>
                    {x.actives.map((q) => (
                      <QuestionField
                        key={q.id}
                        question={q}
                        value={answers[q.id]}
                        readOnly={readOnly}
                        manquante={!readOnly && manquantes.has(q.id)}
                        onChange={(v) => repondre(q.id, v)}
                      />
                    ))}
                    {x.retirees.map((q) => (
                      <div key={q.id} className="opacity-60">
                        <QuestionField
                          question={q}
                          value={answers[q.id]}
                          readOnly
                          onChange={() => null}
                        />
                        <p className="text-xs text-text-light mt-1">
                          Question retirée du modèle. Réponse conservée ; elle
                          ne se modifie plus.
                        </p>
                      </div>
                    ))}
                  </section>
                )
              )
            })}
          </div>
        ))}
      </div>

      <nav
        aria-label="Sommaire du diagnostic"
        className="hidden xl:flex w-60 shrink-0 flex-col gap-1 overflow-y-auto"
      >
        <p className="text-xs font-medium text-text-light px-2 pb-1">
          Sections · {remplies} sur {sections.length}
        </p>
        {sections.map(({ section, actives }) => {
          const etat = remplissage(actives, answers)
          const aCompleter = actives.some((q) => manquantes.has(q.id))
          return (
            <a
              key={section.id}
              href={`#diag-section-${section.id}`}
              className="flex items-center gap-2 px-2 py-1 rounded text-sm hover:bg-muted"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'w-2.5 h-2.5 rounded-full border border-primary shrink-0',
                  etat === 'plein' && 'bg-primary',
                  etat === 'partiel' &&
                    'bg-[linear-gradient(90deg,var(--color-primary)_50%,transparent_50%)]',
                )}
              />
              <span className="truncate">{section.label}</span>
              {aCompleter && (
                <span
                  className="ml-auto text-destructive"
                  title="Question obligatoire sans réponse"
                >
                  *
                </span>
              )}
              <span className="sr-only">
                {etat === 'plein'
                  ? ' (remplie)'
                  : etat === 'partiel'
                    ? ' (en partie)'
                    : ' (vide)'}
              </span>
            </a>
          )
        })}
      </nav>

      <ConfirmDeleteForm
        open={deleteOpen}
        setOpen={setDeleteOpen}
        onConfirm={() => {
          onDelete()
          setDeleteOpen(false)
        }}
        title="Supprimer le diagnostic"
        description="Voulez-vous vraiment supprimer ce diagnostic éducatif ?"
      />
    </div>
  )
}
