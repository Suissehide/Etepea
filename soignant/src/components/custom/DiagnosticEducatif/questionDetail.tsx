import { Button } from '@etepea/ui/button'
import { Input, TextArea } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import { Archive, Copy, Undo2 } from 'lucide-react'

import {
  ChoixDuType,
  Inspecteur,
  InspecteurBloc,
  ListeReponses,
  OptionInterrupteur,
} from '@/components/settings/editeur.tsx'
import {
  QUESTION_FAMILLE,
  QUESTION_TYPES,
  questionParDefaut,
} from '@/constants/diagnosticQuestion.constant.ts'
import type {
  DiagnosticQuestion,
  QuestionType,
} from '@/types/diagnosticEducatif.ts'

type Props = {
  question: DiagnosticQuestion
  section: string
  reponses: number
  readOnly: boolean
  onChange: (question: DiagnosticQuestion) => void
  onDupliquer: () => void
  onRetirer: () => void
  onRemettre: () => void
  onFermer: () => void
}

const nombreOuNull = (v: string) => (v === '' ? null : Number(v))

// Inspecteur d'une question de modèle (maquette 42b) : chaque saisie part dans le modèle, enregistré seul.
export function QuestionDetail({
  question,
  section,
  reponses,
  readOnly,
  onChange,
  onDupliquer,
  onRetirer,
  onRemettre,
  onFermer,
}: Props) {
  const retiree = !!question.archivedAt
  const figee = readOnly || retiree
  const set = (patch: Partial<DiagnosticQuestion>) =>
    onChange({ ...question, ...patch })

  const changerType = (type: QuestionType) => {
    const defauts = questionParDefaut(type, question.label)
    onChange({
      ...defauts,
      id: question.id,
      help: question.help,
      required: question.required,
    })
  }

  return (
    <Inspecteur
      libelle="Détail de la question"
      type={QUESTION_FAMILLE[question.type]}
      titre={question.label || 'Sans libellé'}
      sousTitre={`Question · ${section}`}
      onFermer={onFermer}
      pied={
        !readOnly &&
        (retiree ? (
          <Button variant="outline" size="sm" onClick={onRemettre}>
            <Undo2 className="w-3.5 h-3.5" />
            Remettre dans le modèle
          </Button>
        ) : (
          <>
            <Button variant="outline" size="sm" onClick={onDupliquer}>
              <Copy className="w-3.5 h-3.5" />
              Dupliquer
            </Button>
            <Button
              variant="icon-danger"
              size="sm"
              className="ml-auto px-2.5"
              onClick={onRetirer}
            >
              <Archive className="w-3.5 h-3.5" />
              Retirer du modèle
            </Button>
          </>
        ))
      }
    >
      <InspecteurBloc titre="Question">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="question-label">Libellé</Label>
          <TextArea
            id="question-label"
            rows={2}
            className="min-h-0"
            value={question.label}
            disabled={figee}
            aria-invalid={!question.label.trim()}
            onChange={(e) => set({ label: e.target.value })}
          />
          {!question.label.trim() && (
            <p className="text-xs text-destructive">
              Le libellé est nécessaire pour enregistrer le modèle.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="question-help">Aide pour le soignant</Label>
          <TextArea
            id="question-help"
            rows={2}
            className="min-h-0"
            value={question.help ?? ''}
            disabled={figee}
            onChange={(e) => set({ help: e.target.value || null })}
          />
        </div>
      </InspecteurBloc>

      <InspecteurBloc titre="Réponse">
        <ChoixDuType
          types={QUESTION_TYPES.map((t) => ({
            valeur: t.value,
            famille: QUESTION_FAMILLE[t.value],
            aide: t.description,
          }))}
          valeur={question.type}
          disabled={figee || reponses > 0}
          onChange={(v) => changerType(v as QuestionType)}
        />
        {reponses > 0 && (
          <p className="text-xs text-text-light">
            Type fixé : {reponses}{' '}
            {reponses > 1 ? 'diagnostics y ont' : 'diagnostic y a'} répondu.
            Pour changer de type, dupliquer la question, puis retirer celle-ci.
          </p>
        )}
        <ReglagesDuType question={question} figee={figee} set={set} />
      </InspecteurBloc>

      <InspecteurBloc titre="Options">
        <OptionInterrupteur
          id="question-obligatoire"
          libelle="Obligatoire"
          description="Signalée dans le diagnostic tant qu’elle est sans réponse."
          checked={!!question.required}
          disabled={figee}
          onChange={(required) => set({ required: required || null })}
        />
      </InspecteurBloc>
    </Inspecteur>
  )
}

function ReglagesDuType({
  question,
  figee,
  set,
}: {
  question: DiagnosticQuestion
  figee: boolean
  set: (patch: Partial<DiagnosticQuestion>) => void
}) {
  const options = question.options ?? []
  if (question.type === 'single_choice' || question.type === 'multi_choice') {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-text-dark">Réponses</span>
        <ListeReponses
          disabled={figee}
          reponses={options.map((o, i) => ({ id: String(i), libelle: o }))}
          onRenommer={(id, libelle) =>
            set({
              options: options.map((o, i) => (String(i) === id ? libelle : o)),
            })
          }
          onRetirer={(id) =>
            set({ options: options.filter((_, i) => String(i) !== id) })
          }
          onAjouter={(libelle) => set({ options: [...options, libelle] })}
          onReordonner={(ids) =>
            set({ options: ids.map((id) => options[Number(id)] ?? '') })
          }
        />
      </div>
    )
  }
  if (question.type === 'scale') {
    return (
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="scale-min">De</Label>
          <Input
            id="scale-min"
            type="number"
            value={question.min ?? ''}
            disabled={figee}
            onChange={(e) => set({ min: nombreOuNull(e.target.value) })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="scale-max">À</Label>
          <Input
            id="scale-max"
            type="number"
            value={question.max ?? ''}
            disabled={figee}
            onChange={(e) => set({ max: nombreOuNull(e.target.value) })}
          />
        </div>
        <Input
          aria-label="Libellé du minimum"
          placeholder="Libellé du minimum"
          value={question.minLabel ?? ''}
          disabled={figee}
          onChange={(e) => set({ minLabel: e.target.value || null })}
        />
        <Input
          aria-label="Libellé du maximum"
          placeholder="Libellé du maximum"
          value={question.maxLabel ?? ''}
          disabled={figee}
          onChange={(e) => set({ maxLabel: e.target.value || null })}
        />
      </div>
    )
  }
  if (question.type === 'number') {
    return (
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="question-unit">Unité</Label>
        <Input
          id="question-unit"
          placeholder="mmHg, %, cigarettes/j"
          value={question.unit ?? ''}
          disabled={figee}
          onChange={(e) => set({ unit: e.target.value || null })}
        />
      </div>
    )
  }
  return null
}
