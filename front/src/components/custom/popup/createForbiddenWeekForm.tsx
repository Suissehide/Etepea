import dayjs from 'dayjs'
import { CalendarX } from 'lucide-react'

import { PopupTeteIcone } from '@/components/ui/pastilleIcone.tsx'
import { Button } from '../../ui/button.tsx'
import { Popup, PopupContent, PopupFooter } from '../../ui/popup.tsx'

interface CreateForbiddenWeekFormProps {
  open: boolean
  setOpen: (open: boolean) => void
  date: string | null
  onConfirm: (date: string) => void
  loading?: boolean
}

export function CreateForbiddenWeekForm({
  open,
  setOpen,
  date,
  onConfirm,
  loading = false,
}: CreateForbiddenWeekFormProps) {
  const monday = dayjs.utc(date ?? undefined).isoWeekday(1)
  const sunday = monday.add(6, 'day')
  const from =
    monday.year() === sunday.year()
      ? monday.month() === sunday.month()
        ? monday.format('D')
        : monday.format('D MMMM')
      : monday.format('D MMMM YYYY')

  return (
    <Popup modal open={open} onOpenChange={setOpen}>
      <PopupContent className="w-[440px] rounded-xl">
        <PopupTeteIcone
          icone={CalendarX}
          ton="danger"
          titre="Interdire la semaine"
          description="Aucun créneau ne pourra y être planifié."
        />

        <div className="px-5 py-[18px]">
          <div className="flex flex-col gap-1 rounded-lg bg-muted px-3 py-2.5">
            <span className="text-xs text-text-light">Semaine</span>
            <span className="text-sm font-semibold text-foreground">
              du {from} au {sunday.format('D MMMM YYYY')}
            </span>
          </div>
        </div>

        <PopupFooter className="px-5 py-3.5">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Annuler
          </Button>
          <Button
            variant="destructive"
            onClick={() => date && onConfirm(date)}
            disabled={loading}
          >
            <CalendarX className="h-4 w-4" />
            {loading ? 'En cours...' : 'Interdire la semaine'}
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}
