import { Check, type LucideIcon, X } from 'lucide-react'
import type React from 'react'

import { Button } from '../../ui/button.tsx'
import { PastilleIcone } from '../../ui/pastilleIcone.tsx'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '../../ui/sheet.tsx'

// Panneau de modification d'un référentiel : la création reste en popup.
interface EditSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  onSave: () => void
  saving?: boolean
  // En-tête à pastille, comme les fenêtres : icône et phrase sous le titre.
  icone?: LucideIcon
  description?: React.ReactNode
  children: React.ReactNode
}

export function EditSheet({
  open,
  onOpenChange,
  title,
  onSave,
  saving,
  icone,
  description,
  children,
}: EditSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full">
        {icone ? (
          <SheetHeader className="flex-row items-start gap-3.5 space-y-0 border-b border-border px-5 pt-[18px] pb-4 pr-14">
            <PastilleIcone icone={icone} />
            <div className="flex flex-col gap-0.5">
              <SheetTitle className="m-0 text-lg font-bold">{title}</SheetTitle>
              {description && (
                <p className="m-0 text-[13px] leading-snug text-text-light text-pretty">
                  {description}
                </p>
              )}
            </div>
          </SheetHeader>
        ) : (
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
          </SheetHeader>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            onSave()
          }}
          className="flex-1 min-h-0 overflow-y-auto px-4 py-2 space-y-4"
        >
          {children}
        </form>

        <div className="px-4 py-4 flex justify-end gap-4 shrink-0 border-t border-border-dark">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            <X className="w-4 h-4" />
            Annuler
          </Button>
          <Button variant="default" isLoading={saving} onClick={onSave}>
            <Check className="w-4 h-4" />
            Enregistrer
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
