import { cn } from '@etepea/ui/cn'
import { Input, TextArea } from '@etepea/ui/input'
import type { ReactNode } from 'react'

import { NIVEAUX_COMPETENCE } from '@/constants/diagnosticQuestion.constant.ts'
import type {
  AnswerValue,
  DiagnosticQuestion,
  QuestionType,
} from '@/types/diagnosticEducatif.ts'

function Pastilles({
  options,
  choisies,
  readOnly,
  onBasculer,
  label,
}: {
  options: { value: string; label: string }[]
  choisies: string[]
  readOnly: boolean
  onBasculer: (value: string) => void
  label: string
}) {
  return (
    <fieldset aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = choisies.includes(o.value)
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            disabled={readOnly}
            onClick={() => onBasculer(o.value)}
            className={cn(
              'min-w-9 px-3 py-1 rounded-full border text-sm cursor-pointer disabled:cursor-default',
              active
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border bg-white',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </fieldset>
  )
}

const enOptions = (valeurs: string[]) =>
  valeurs.map((v) => ({ value: v, label: v }))

type ChampProps = {
  id: string
  q: DiagnosticQuestion
  value: AnswerValue | undefined
  readOnly: boolean
  onChange: (value: AnswerValue) => void
}

const texte = (v: AnswerValue | undefined) => (typeof v === 'string' ? v : '')

const ChoixUnique = ({
  q,
  value,
  readOnly,
  onChange,
  options,
}: ChampProps & { options: string[] }) => (
  <Pastilles
    label={q.label}
    options={enOptions(options)}
    choisies={typeof value === 'string' ? [value] : []}
    readOnly={readOnly}
    onBasculer={(v) => onChange(value === v ? null : v)}
  />
)

const ChoixMultiple = ({ q, value, readOnly, onChange }: ChampProps) => {
  const choisies = Array.isArray(value) ? value : []
  return (
    <Pastilles
      label={q.label}
      options={enOptions(q.options ?? [])}
      choisies={choisies}
      readOnly={readOnly}
      onBasculer={(v) =>
        onChange(
          choisies.includes(v)
            ? choisies.filter((c) => c !== v)
            : [...choisies, v],
        )
      }
    />
  )
}

const OuiNon = ({ q, value, readOnly, onChange }: ChampProps) => (
  <Pastilles
    label={q.label}
    options={[
      { value: 'oui', label: 'Oui' },
      { value: 'non', label: 'Non' },
    ]}
    choisies={value === true ? ['oui'] : value === false ? ['non'] : []}
    readOnly={readOnly}
    onBasculer={(v) => {
      const b = v === 'oui'
      onChange(value === b ? null : b)
    }}
  />
)

const Echelle = ({ q, value, readOnly, onChange }: ChampProps) => {
  const min = q.min ?? 0
  const max = q.max ?? 10
  const niveaux = Array.from({ length: Math.max(0, max - min + 1) }, (_, i) =>
    String(min + i),
  )
  return (
    <div className="flex flex-col gap-1 w-fit">
      <Pastilles
        label={q.label}
        options={enOptions(niveaux)}
        choisies={typeof value === 'number' ? [String(value)] : []}
        readOnly={readOnly}
        onBasculer={(v) => onChange(value === Number(v) ? null : Number(v))}
      />
      {(q.minLabel || q.maxLabel) && (
        <div className="flex justify-between gap-4 text-xs text-text-light">
          <span>{q.minLabel}</span>
          <span>{q.maxLabel}</span>
        </div>
      )}
    </div>
  )
}

const Nombre = ({ id, q, value, readOnly, onChange }: ChampProps) => (
  <div className="flex items-center gap-2">
    <Input
      id={id}
      type="number"
      className="w-40"
      value={typeof value === 'number' ? value : ''}
      disabled={readOnly}
      onChange={(e) =>
        onChange(e.target.value === '' ? null : Number(e.target.value))
      }
    />
    {q.unit && <span className="text-sm text-text-light">{q.unit}</span>}
  </div>
)

const CHAMPS: Record<QuestionType, (p: ChampProps) => ReactNode> = {
  short_text: ({ id, value, readOnly, onChange }) => (
    <Input
      id={id}
      value={texte(value)}
      disabled={readOnly}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
  long_text: ({ id, value, readOnly, onChange }) => (
    <TextArea
      id={id}
      value={texte(value)}
      disabled={readOnly}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
  single_choice: (p) => <ChoixUnique {...p} options={p.q.options ?? []} />,
  competence: (p) => <ChoixUnique {...p} options={NIVEAUX_COMPETENCE} />,
  multi_choice: ChoixMultiple,
  yes_no: OuiNon,
  scale: Echelle,
  number: Nombre,
  date: ({ id, value, readOnly, onChange }) => (
    <Input
      id={id}
      type="date"
      className="w-48"
      value={texte(value)}
      disabled={readOnly}
      onChange={(e) => onChange(e.target.value || null)}
    />
  ),
}

export function QuestionField({
  question,
  value,
  readOnly,
  onChange,
  manquante = false,
}: {
  question: DiagnosticQuestion
  value: AnswerValue | undefined
  readOnly: boolean
  onChange: (value: AnswerValue) => void
  // Question obligatoire encore sans réponse : signalée, sans bloquer.
  manquante?: boolean
}) {
  const id = `diag-q-${question.id}`
  const Champ = CHAMPS[question.type]
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-text-dark">
        {question.label}
        {question.required && (
          <span className="text-destructive" title="Question obligatoire">
            {' '}
            *
          </span>
        )}
      </label>
      {manquante && (
        <p className="text-xs text-destructive">
          Question obligatoire, encore sans réponse.
        </p>
      )}
      {question.help && (
        <p className="text-xs text-text-light">{question.help}</p>
      )}
      <Champ
        id={id}
        q={question}
        value={value}
        readOnly={readOnly}
        onChange={onChange}
      />
    </div>
  )
}
