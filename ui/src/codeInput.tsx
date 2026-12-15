import { useRef } from 'react'

import { cn } from './cn'

// Code à usage unique en cases séparées ; le collage du code entier remplit toutes les cases.
export function CodeInput({
  value,
  onChange,
  length = 6,
  label,
  disabled,
  className,
}: {
  value: string
  onChange: (value: string) => void
  length?: number
  label: string
  disabled?: boolean
  className?: string
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const focus = (i: number) =>
    refs.current[Math.max(0, Math.min(i, length - 1))]?.focus()

  const write = (from: number, typed: string) => {
    const digits = typed.replace(/\D/g, '')
    if (!digits) {
      return
    }
    const next = (value.slice(0, from) + digits).slice(0, length)
    onChange(next)
    focus(next.length)
  }

  return (
    <fieldset
      className={cn('m-0 flex gap-2 border-0 p-0', className)}
      disabled={disabled}
    >
      <legend className="sr-only">{label}</legend>
      {Array.from({ length }, (_, i) => (
        <input
          aria-label={`Chiffre ${i + 1} sur ${length}`}
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          className={cn(
            'h-12 w-10 min-w-0 flex-1 rounded-lg border border-border-dark bg-white text-center text-2xl font-semibold text-foreground',
            'outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 disabled:opacity-50',
            'confort:h-14 confort:max-w-14',
          )}
          inputMode="numeric"
          key={i}
          onChange={(e) => write(i, e.target.value.slice(-length))}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !value[i]) {
              e.preventDefault()
              onChange(value.slice(0, i - 1))
              focus(i - 1)
            } else if (e.key === 'Backspace') {
              e.preventDefault()
              onChange(value.slice(0, i))
            } else if (e.key === 'ArrowLeft') {
              focus(i - 1)
            } else if (e.key === 'ArrowRight') {
              focus(i + 1)
            }
          }}
          onPaste={(e) => {
            e.preventDefault()
            write(0, e.clipboardData.getData('text'))
          }}
          ref={(el) => {
            refs.current[i] = el
          }}
          value={value[i] ?? ''}
        />
      ))}
    </fieldset>
  )
}
