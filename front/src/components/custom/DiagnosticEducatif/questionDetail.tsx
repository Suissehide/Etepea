import { Copy, Trash2, Undo2 } from 'lucide-react'

import { Button } from '@/components/ui/button.tsx'
import { Input, TextArea } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Select } from '@/components/ui/select.tsx'
import { TagInput } from '@/components/ui/tagInput.tsx'
import {
  QUESTION_TYPES,
  questionParDefaut,
} from '@/constants/diagnosticQuestion.constant.ts'
import type {
  DiagnosticQuestion,
  QuestionType,
} from '@/types/diagnosticEducatif.ts'

type Props = {
  question: DiagnosticQuestion
  reponses: number
  readOnly: boolean
  onChange: (question: DiagnosticQuestion) => void
  onDupliquer: () => void
  onRetirer: () => void
  onRemettre: () => void
}

const nombreOuNull = (v: string) => (v === '' ? null : Number(v))

export function QuestionDetail({
  question,
  reponses,
  readOnly,
  onChange,
  onDupliquer,
  onRetirer,
  onRemettre,
}: Props) {
  const retiree = !!question.archivedAt
  const figee = readOnly || retiree
  const set = (patch: Partial<DiagnosticQuestion>) =>
    onChange({ ...question, ...patch })

  const changerType = (type: QuestionType) => {
    const defauts = questionParDefaut(type, question.label)
    onChange({ ...defauts, id: question.id, help: question.help })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="question-label">Libellé</Label>
        <TextArea
          id="question-label"
          rows={2}
          className="min-h-0"
          value={question.label}
          disabled={figee}
          onChange={(e) => set({ label: e.target.value })}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="question-type">Type</Label>
        <Select
          id="question-type"
          clearable={false}
          options={QUESTION_TYPES.map((t) => ({
            value: t.value,
            label: t.label,
            hint: t.description,
          }))}
          value={question.type}
          disabled={figee || reponses > 0}
          onValueChange={(v) => changerType(v as QuestionType)}
        />
        {reponses > 0 && (
          <p className="text-xs text-text-light">
            Fixé : {reponses}{' '}
            {reponses > 1 ? 'diagnostics y ont' : 'diagnostic y a'} répondu.
            Pour changer de type, dupliquer la question, puis retirer celle-ci.
          </p>
        )}
      </div>

      <ReglagesDuType question={question} figee={figee} set={set} />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="question-help">Aide pour le soignant</Label>
        <TextArea
          id="question-help"
          rows={3}
          value={question.help ?? ''}
          disabled={figee}
          onChange={(e) => set({ help: e.target.value || null })}
        />
      </div>

      {!readOnly && (
        <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
          {retiree ? (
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
              <Button variant="outline" size="sm" onClick={onRetirer}>
                <Trash2 className="w-3.5 h-3.5 text-destructive" />
                Retirer du modèle
              </Button>
            </>
          )}
        </div>
      )}
    </div>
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
  return (
    <>
      {(question.type === 'single_choice' ||
        question.type === 'multi_choice') && (
        <div className="flex flex-col gap-1.5">
          <Label>Choix</Label>
          {figee ? (
            <p className="text-sm">{options.join(', ')}</p>
          ) : (
            <TagInput
              value={options}
              onChange={(v) => set({ options: v })}
              placeholder="Ajouter un choix..."
            />
          )}
        </div>
      )}

      {question.type === 'scale' && (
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
      )}

      {question.type === 'number' && (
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
      )}
    </>
  )
}
