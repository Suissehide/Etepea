import {
  DatePicker as MuiDatePicker,
  type DatePickerProps as MuiDatePickerProps,
} from '@mui/x-date-pickers'
import { CalendarDays } from 'lucide-react'

import { cn } from './cn'

interface DatePickerProps extends MuiDatePickerProps {
  className?: string
  label?: string
  // Croix pour vider le champ, quand une date vide est permise.
  clearable?: boolean
}

export const DatePicker = ({
  value,
  onChange,
  label,
  className = '',
  clearable = false,
  slots,
  ...props
}: DatePickerProps) => {
  return (
    <MuiDatePicker
      value={value}
      onChange={onChange}
      label={label}
      timezone="UTC"
      localeText={{ fieldClearLabel: 'Vider la date' }}
      slots={{
        openPickerIcon: () => <CalendarDays className="h-4 w-4 text-primary" />,
        ...slots,
      }}
      {...props}
      slotProps={{
        field: {
          clearable,
          clearButtonPosition: 'end',
          openPickerButtonPosition: 'start',
        },
        textField: {
          variant: 'outlined',
          sx: {
            '& .MuiOutlinedInput-root': {
              flexDirection: 'row',
            },
            '& .MuiInputAdornment-positionStart': {
              marginLeft: '4px',
              marginRight: '18px',
            },
            '& .MuiInputAdornment-positionEnd': {
              marginRight: '-6px',
            },
            '& .MuiIconButton-root': {
              padding: '2px',
              color: 'inherit',
            },
          },
          slotProps: {
            input: {
              className: cn(
                'h-[36px] text-sm bg-background border border-border rounded-md shadow-none',
                className,
              ),
              classes: { notchedOutline: 'border-none' },
            },
          },
        },
        popper: {
          placement: 'bottom-start',
          disablePortal: true,
          // Limite = l'écran : sinon un conteneur scrollable (corps de popup) fait basculer le calendrier au-dessus.
          modifiers: [
            {
              name: 'flip',
              enabled: true,
              options: { boundary: document.body },
            },
            {
              name: 'preventOverflow',
              enabled: true,
              options: { altAxis: true, boundary: document.body },
            },
          ],
        },
      }}
    />
  )
}
