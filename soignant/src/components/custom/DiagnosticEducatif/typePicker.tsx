import {
  Popup,
  PopupBody,
  PopupContent,
  PopupHeader,
  PopupTitle,
} from '@etepea/ui/popup'

import { TypeIcone } from '@/components/settings/editeur.tsx'
import {
  QUESTION_FAMILLE,
  QUESTION_TYPES,
} from '@/constants/diagnosticQuestion.constant.ts'
import type { QuestionType } from '@/types/diagnosticEducatif.ts'

export function TypePicker({
  open,
  onOpenChange,
  onChoisir,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onChoisir: (type: QuestionType) => void
}) {
  return (
    <Popup modal open={open} onOpenChange={onOpenChange}>
      <PopupContent>
        <PopupHeader>
          <PopupTitle>Type de la question</PopupTitle>
        </PopupHeader>
        <PopupBody>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {QUESTION_TYPES.map((t) => (
              <li key={t.value}>
                <button
                  type="button"
                  onClick={() => onChoisir(t.value)}
                  className="w-full flex items-center gap-3 text-left rounded-lg border border-border px-3 py-2 cursor-pointer hover:border-primary hover:bg-primary/5"
                >
                  <TypeIcone type={QUESTION_FAMILLE[t.value]} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{t.label}</span>
                    <span className="block text-xs text-text-light">
                      {t.description}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </PopupBody>
      </PopupContent>
    </Popup>
  )
}
