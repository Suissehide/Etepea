import { Check, Plus, Trash2, Undo2 } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useState } from 'react'

import { ConfirmDeleteForm } from '@/components/custom/popup/confirmDeleteForm.tsx'
import { IconButton, MoveButtons } from '@/components/settings/iconButton.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import {
  nouvelId,
  QUESTION_TYPE_LABEL,
  questionParDefaut,
} from '@/constants/diagnosticQuestion.constant.ts'
import { cn } from '@/libs/utils.ts'
import type {
  DiagnosticQuestion,
  DiagnosticSection,
} from '@/types/diagnosticEducatif.ts'
import { QuestionDetail } from './questionDetail.tsx'
import { TypePicker } from './typePicker.tsx'

type Props = {
  sections: DiagnosticSection[]
  answerCounts: Record<string, number>
  readOnly?: boolean
  saving?: boolean
  onSave: (sections: DiagnosticSection[]) => Promise<unknown>
  // Entête propre à l'écran (nom du modèle, boutons) au-dessus des trois colonnes.
  header?: ReactNode
}

const messageRetrait = (n: number) =>
  `${n > 1 ? `Les ${n} diagnostics qui y ont répondu gardent leur réponse` : 'Le diagnostic qui y a répondu garde sa réponse'}, affichée grisée en fin de section. Les autres diagnostics, et les nouveaux, n'afficheront plus la question. Vous pourrez la remettre depuis l'onglet « Retirées ».`

const maintenant = () => new Date().toISOString()

const deplacer = <T,>(liste: T[], de: number, vers: number) => {
  const copie = [...liste]
  const [item] = copie.splice(de, 1)
  if (item !== undefined) {
    copie.splice(vers, 0, item)
  }
  return copie
}

// Les groupes dans l'ordre de leur première section : le sommaire suit l'ordre du modèle.
export const groupesDe = (sections: DiagnosticSection[]) => {
  const groupes: { nom: string; sections: DiagnosticSection[] }[] = []
  for (const section of sections) {
    const dernier = groupes.at(-1)
    if (dernier && dernier.nom === section.group) {
      dernier.sections.push(section)
    } else {
      groupes.push({ nom: section.group, sections: [section] })
    }
  }
  return groupes
}

export function ModeleEditor({
  sections: initiales,
  answerCounts,
  readOnly = false,
  saving = false,
  onSave,
  header,
}: Props) {
  const [sections, setSections] = useState(initiales)
  const [modifie, setModifie] = useState(false)
  const [enregistre, setEnregistre] = useState(false)
  const [sectionId, setSectionId] = useState<string | null>(
    initiales[0]?.id ?? null,
  )
  const [questionId, setQuestionId] = useState<string | null>(null)
  const [onglet, setOnglet] = useState<'actives' | 'retirees'>('actives')
  const [choixType, setChoixType] = useState(false)
  const [aRetirer, setARetirer] = useState<DiagnosticQuestion | null>(null)

  useEffect(() => {
    setSections(initiales)
    setModifie(false)
  }, [initiales])

  const reponsesDe = (id: string) => answerCounts[id] ?? 0
  const section = sections.find((s) => s.id === sectionId) ?? null
  const question = section?.questions.find((q) => q.id === questionId) ?? null
  const actives = section?.questions.filter((q) => !q.archivedAt) ?? []
  const retirees = section?.questions.filter((q) => q.archivedAt) ?? []
  const visibles = onglet === 'actives' ? actives : retirees
  const groupes = useMemo(() => groupesDe(sections), [sections])

  const changer = (next: DiagnosticSection[]) => {
    setSections(next)
    setModifie(true)
    setEnregistre(false)
  }
  const changerSection = (patch: Partial<DiagnosticSection>) =>
    changer(sections.map((s) => (s.id === sectionId ? { ...s, ...patch } : s)))
  const changerQuestions = (questions: DiagnosticQuestion[]) =>
    changerSection({ questions })
  const remplacerQuestion = (q: DiagnosticQuestion) =>
    changerQuestions(
      (section?.questions ?? []).map((x) => (x.id === q.id ? q : x)),
    )

  const ajouterSection = () => {
    const nouvelle: DiagnosticSection = {
      id: nouvelId('s'),
      label: 'Nouvelle section',
      group: section?.group ?? '',
      questions: [],
    }
    const rang = section ? sections.indexOf(section) + 1 : sections.length
    const next = [...sections]
    next.splice(rang, 0, nouvelle)
    changer(next)
    setSectionId(nouvelle.id)
    setQuestionId(null)
  }

  // Une section qui a des réponses se retire (grisée côté patient), sinon elle disparaît.
  const retirerSection = () => {
    if (!section) {
      return
    }
    const repondue = section.questions.some((q) => reponsesDe(q.id) > 0)
    changer(
      repondue
        ? sections.map((s) =>
            s.id === section.id ? { ...s, archivedAt: maintenant() } : s,
          )
        : sections.filter((s) => s.id !== section.id),
    )
    if (!repondue) {
      setSectionId(sections.find((s) => s.id !== section.id)?.id ?? null)
    }
  }

  const ajouterQuestion = (type: DiagnosticQuestion['type']) => {
    const nouvelle = questionParDefaut(type)
    changerQuestions([...(section?.questions ?? []), nouvelle])
    setOnglet('actives')
    setQuestionId(nouvelle.id)
    setChoixType(false)
  }

  const dupliquer = (q: DiagnosticQuestion) => {
    const copie = { ...q, id: nouvelId('q'), label: `${q.label} (copie)` }
    const liste = section?.questions ?? []
    const rang = liste.findIndex((x) => x.id === q.id) + 1
    changerQuestions([...liste.slice(0, rang), copie, ...liste.slice(rang)])
    setQuestionId(copie.id)
  }

  const retirer = (q: DiagnosticQuestion) => {
    const liste = section?.questions ?? []
    changerQuestions(
      reponsesDe(q.id) > 0
        ? liste.map((x) =>
            x.id === q.id ? { ...x, archivedAt: maintenant() } : x,
          )
        : liste.filter((x) => x.id !== q.id),
    )
    setQuestionId(null)
    setARetirer(null)
  }

  const deplacerQuestion = (q: DiagnosticQuestion, sens: -1 | 1) => {
    const liste = section?.questions ?? []
    const rang = liste.indexOf(q)
    // On saute les questions de l'autre onglet : l'ordre visible est celui qui compte.
    let cible = rang + sens
    while (liste[cible] && !!liste[cible]?.archivedAt !== !!q.archivedAt) {
      cible += sens
    }
    if (liste[cible]) {
      changerQuestions(deplacer(liste, rang, cible))
    }
  }

  const enregistrer = async () => {
    await onSave(sections)
    setModifie(false)
    setEnregistre(true)
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">{header}</div>
        {!readOnly && (
          <div className="flex items-center gap-3">
            {enregistre && !modifie && (
              <span className="text-xs text-text-light flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                Modifications enregistrées
              </span>
            )}
            <Button
              onClick={enregistrer}
              disabled={!modifie}
              isLoading={saving}
            >
              Enregistrer
            </Button>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[240px_1fr_320px] gap-3">
        <nav
          aria-label="Sommaire du modèle"
          className="bg-white border border-border rounded-lg p-2 overflow-y-auto"
        >
          <SommaireDuModele
            groupes={groupes}
            sectionId={sectionId}
            onChoisir={(id) => {
              setSectionId(id)
              setQuestionId(null)
              setOnglet('actives')
            }}
          />
          {!readOnly && (
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              onClick={ajouterSection}
            >
              <Plus className="w-3.5 h-3.5" />
              Ajouter une section
            </Button>
          )}
        </nav>

        <section className="bg-white border border-border rounded-lg p-4 overflow-y-auto flex flex-col gap-3">
          {!section && (
            <p className="text-sm text-text-light">
              Ce modèle n'a pas encore de section.
            </p>
          )}
          {section && (
            <>
              <EnteteDeSection
                section={section}
                readOnly={readOnly}
                premiere={sections.indexOf(section) === 0}
                derniere={sections.indexOf(section) === sections.length - 1}
                onChange={changerSection}
                onDeplacer={(sens) => {
                  const rang = sections.indexOf(section)
                  changer(deplacer(sections, rang, rang + sens))
                }}
                onRetirer={retirerSection}
              />

              <div className="flex gap-4 border-b border-border text-sm">
                {(
                  [
                    ['actives', 'Questions', actives.length],
                    ['retirees', 'Retirées', retirees.length],
                  ] as const
                ).map(([valeur, libelle, nombre]) => (
                  <button
                    key={valeur}
                    type="button"
                    aria-pressed={onglet === valeur}
                    onClick={() => {
                      setOnglet(valeur)
                      setQuestionId(null)
                    }}
                    className={cn(
                      'pb-2 -mb-px border-b-2 cursor-pointer',
                      onglet === valeur
                        ? 'border-primary text-primary'
                        : 'border-transparent text-text-light',
                    )}
                  >
                    {libelle} · {nombre}
                  </button>
                ))}
              </div>

              <ListeDesQuestions
                questions={visibles}
                questionId={questionId}
                onglet={onglet}
                readOnly={readOnly}
                reponsesDe={reponsesDe}
                onChoisir={setQuestionId}
                onDeplacer={deplacerQuestion}
              />

              {!readOnly && onglet === 'actives' && !section.archivedAt && (
                <Button
                  variant="outline"
                  size="sm"
                  className="self-start"
                  onClick={() => setChoixType(true)}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter une question
                </Button>
              )}
            </>
          )}
        </section>

        <aside className="bg-white border border-border rounded-lg p-4 overflow-y-auto">
          {question ? (
            <QuestionDetail
              question={question}
              reponses={reponsesDe(question.id)}
              readOnly={readOnly}
              onChange={remplacerQuestion}
              onDupliquer={() => dupliquer(question)}
              onRetirer={() =>
                reponsesDe(question.id) > 0
                  ? setARetirer(question)
                  : retirer(question)
              }
              onRemettre={() =>
                remplacerQuestion({ ...question, archivedAt: null })
              }
            />
          ) : (
            <p className="text-sm text-text-light">
              Sélectionnez une question pour la modifier.
            </p>
          )}
        </aside>
      </div>

      <TypePicker
        open={choixType}
        onOpenChange={setChoixType}
        onChoisir={ajouterQuestion}
      />

      <ConfirmDeleteForm
        open={!!aRetirer}
        setOpen={(open) => !open && setARetirer(null)}
        onConfirm={() => aRetirer && retirer(aRetirer)}
        title={`Retirer « ${aRetirer?.label ?? ''} » du modèle ?`}
        description={messageRetrait(reponsesDe(aRetirer?.id ?? ''))}
        confirmLabel="Retirer"
      />
    </div>
  )
}

function SommaireDuModele({
  groupes,
  sectionId,
  onChoisir,
}: {
  groupes: ReturnType<typeof groupesDe>
  sectionId: string | null
  onChoisir: (id: string) => void
}) {
  return (
    <>
      {groupes.map((groupe) => (
        <div key={`${groupe.nom}-${groupe.sections[0]?.id}`}>
          {groupe.nom && (
            <p className="px-2 pt-3 pb-1 text-xs font-medium text-text-light uppercase">
              {groupe.nom}
            </p>
          )}
          <ul>
            {groupe.sections.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => onChoisir(s.id)}
                  className={cn(
                    'w-full text-left px-2 py-1.5 rounded text-sm flex justify-between gap-2 cursor-pointer hover:bg-muted',
                    s.id === sectionId && 'bg-primary/10 text-primary',
                    s.archivedAt && 'text-text-light line-through',
                  )}
                >
                  <span className="truncate">{s.label}</span>
                  <span className="text-xs text-text-light shrink-0">
                    {s.questions.filter((q) => !q.archivedAt).length}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  )
}

function ListeDesQuestions({
  questions,
  questionId,
  onglet,
  readOnly,
  reponsesDe,
  onChoisir,
  onDeplacer,
}: {
  questions: DiagnosticQuestion[]
  questionId: string | null
  onglet: 'actives' | 'retirees'
  readOnly: boolean
  reponsesDe: (id: string) => number
  onChoisir: (id: string) => void
  onDeplacer: (q: DiagnosticQuestion, sens: -1 | 1) => void
}) {
  return (
    <ul className="flex flex-col gap-1.5">
      {questions.map((q, rang) => (
        <li
          key={q.id}
          className={cn(
            'flex items-center gap-2 rounded border px-3 py-2',
            q.id === questionId
              ? 'border-primary bg-primary/5'
              : 'border-border',
          )}
        >
          <button
            type="button"
            onClick={() => onChoisir(q.id)}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <span className="block text-sm truncate">{q.label}</span>
            <span className="block text-xs text-text-light">
              {QUESTION_TYPE_LABEL[q.type]}
              {reponsesDe(q.id) > 0 &&
                ` · ${reponsesDe(q.id)} réponse${reponsesDe(q.id) > 1 ? 's' : ''}`}
            </span>
          </button>
          {!readOnly && onglet === 'actives' && (
            <MoveButtons
              upDisabled={rang === 0}
              downDisabled={rang === questions.length - 1}
              onUp={() => onDeplacer(q, -1)}
              onDown={() => onDeplacer(q, 1)}
            />
          )}
        </li>
      ))}
      {questions.length === 0 && (
        <li className="text-sm text-text-light py-4 text-center">
          {onglet === 'actives'
            ? 'Aucune question dans cette section.'
            : 'Aucune question retirée.'}
        </li>
      )}
    </ul>
  )
}

function EnteteDeSection({
  section,
  readOnly,
  premiere,
  derniere,
  onChange,
  onDeplacer,
  onRetirer,
}: {
  section: DiagnosticSection
  readOnly: boolean
  premiere: boolean
  derniere: boolean
  onChange: (patch: Partial<DiagnosticSection>) => void
  onDeplacer: (sens: -1 | 1) => void
  onRetirer: () => void
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex-[2] min-w-48 flex flex-col gap-1.5">
        <Label htmlFor="section-label">Section</Label>
        <Input
          id="section-label"
          value={section.label}
          disabled={readOnly || !!section.archivedAt}
          onChange={(e) => onChange({ label: e.target.value })}
        />
      </div>
      <div className="flex-1 min-w-40 flex flex-col gap-1.5">
        <Label htmlFor="section-group">Regroupement</Label>
        <Input
          id="section-group"
          placeholder="Qu'est-ce qu'il sait ?"
          value={section.group}
          disabled={readOnly || !!section.archivedAt}
          onChange={(e) => onChange({ group: e.target.value })}
        />
      </div>
      {!readOnly && (
        <div className="flex pb-0.5">
          <MoveButtons
            upLabel="Monter la section"
            downLabel="Descendre la section"
            upDisabled={premiere}
            downDisabled={derniere}
            onUp={() => onDeplacer(-1)}
            onDown={() => onDeplacer(1)}
          />
          {section.archivedAt ? (
            <IconButton
              label="Remettre la section"
              onClick={() => onChange({ archivedAt: null })}
            >
              <Undo2 className="w-4 h-4" />
            </IconButton>
          ) : (
            <IconButton danger label="Retirer la section" onClick={onRetirer}>
              <Trash2 className="w-4 h-4" />
            </IconButton>
          )}
        </div>
      )}
    </div>
  )
}
