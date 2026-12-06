import { Check, X } from 'lucide-react'
import type React from 'react'

import { Button } from '../../ui/button.tsx'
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
  children: React.ReactNode
}

export function EditSheet({
  open,
  onOpenChange,
  title,
  onSave,
  saving,
  children,
}: EditSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>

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
