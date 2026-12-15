import { ClearButton } from '@etepea/ui/clearButton'
import { cn } from '@etepea/ui/cn'
import { Check, ChevronDown, X } from 'lucide-react'
import { Popover, Select as RadixSelect } from 'radix-ui'
import React, { useRef, useState } from 'react'

import {
  TooltipContent,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from './tooltip.tsx'

// ─── Select ──────────────────────────────────────────────────────────────────

export interface SelectOption {
  value: string | number
  label: string
  group?: string
  /** Une couleur, ou plusieurs quand le libelle en recouvre plusieurs. */
  color?: string | string[]
  hint?: string
}

export interface SelectProps {
  id?: string
  options: SelectOption[]
  placeholder?: string
  emptyMessage?: string
  className?: string
  clearable?: boolean
  searchable?: boolean
  /** Mode recherche : nombre d'options affichées au plus, le reste en tapant. */
  maxResults?: number
  icon?: React.ReactNode
  value?: string | number
  onValueChange?: (value: string) => void
  disabled?: boolean
  'aria-describedby'?: string
  'aria-label'?: string
  /** Libellé long sur deux lignes au plus, le champ grandit : sinon il est tronqué. */
  wrap?: boolean
}

// Une pastille par couleur : un meme libelle peut en porter plusieurs (un tag de parcours porte
// par plusieurs modeles, chacun de sa couleur).
const ColorDot = ({ color }: { color?: string | string[] }) => {
  const couleurs = Array.isArray(color) ? color : color ? [color] : []
  return couleurs.length ? (
    <span className="flex items-center gap-0.5 shrink-0">
      {couleurs.map((couleur) => (
        <span
          key={couleur}
          className="w-2.5 h-2.5 rounded-full"
          style={{ backgroundColor: couleur }}
        />
      ))}
    </span>
  ) : null
}

// Infobulle du texte de [data-libelle], seulement quand il est coupé.
function InfobulleSiCoupe({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [texte, setTexte] = useState('')
  const texteSiCoupe = () => {
    const el = ref.current?.querySelector('[data-libelle]')
    const coupe =
      el &&
      (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight)
    return coupe ? (el.textContent ?? '') : ''
  }
  return (
    <TooltipProvider>
      <TooltipRoot
        open={!!texte}
        onOpenChange={(o) => setTexte(o ? texteSiCoupe() : '')}
      >
        <TooltipTrigger asChild ref={ref}>
          {children}
        </TooltipTrigger>
        <TooltipContent>{texte}</TooltipContent>
      </TooltipRoot>
    </TooltipProvider>
  )
}

// Options filtrees du mode recherche, un trait entre deux groupes.
function SearchableOptions({
  options,
  emptyMessage,
  value,
  onSelect,
}: {
  options: SelectOption[]
  emptyMessage: string
  value?: string | number
  onSelect: (value: string) => void
}) {
  if (options.length === 0) {
    return (
      <li className="px-2 py-1.5 text-sm text-text-light">{emptyMessage}</li>
    )
  }
  return options.map((option, idx) => {
    const prevGroup = idx > 0 ? options[idx - 1].group : undefined
    const newGroup = idx === 0 || option.group !== prevGroup

    return (
      <React.Fragment key={option.value}>
        {newGroup && idx > 0 && <hr className="my-1 border-t border-border" />}
        {newGroup && option.group && (
          <li className="px-2 pt-1 pb-0.5 text-xs font-medium text-text-light">
            {option.group}
          </li>
        )}
        <li className="relative flex select-none items-center rounded text-sm hover:bg-primary/20">
          <InfobulleSiCoupe>
            <button
              type="button"
              onClick={() => onSelect(option.value.toString())}
              className="cursor-pointer flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left"
            >
              <span className="flex items-center gap-2 min-w-0">
                <ColorDot color={option.color} />
                <span data-libelle className="truncate">
                  {option.label}
                </span>
              </span>
              {option.hint && (
                <span className="ml-auto text-xs text-text-light shrink-0">
                  {option.hint}
                </span>
              )}
              {option.value.toString() === value?.toString() && (
                <Check className="h-4 w-4 text-primary shrink-0" />
              )}
            </button>
          </InfobulleSiCoupe>
        </li>
      </React.Fragment>
    )
  })
}

// Libellé sur deux lignes (le champ grandit) ou tronqué sur une seule.
const enroule = (wrap: boolean) =>
  wrap
    ? { trigger: 'h-auto min-h-9', value: 'line-clamp-2' }
    : { trigger: '', value: 'truncate' }

export const Select = React.forwardRef<HTMLButtonElement, SelectProps>(
  (
    {
      options,
      placeholder,
      emptyMessage = 'Aucune option',
      className,
      id,
      value,
      onValueChange,
      clearable = true,
      searchable = false,
      maxResults,
      icon,
      disabled,
      'aria-describedby': ariaDescribedBy,
      'aria-label': ariaLabel,
      wrap = false,
    },
    ref,
  ) => {
    const [searchTerm, setSearchTerm] = useState('')
    const [open, setOpen] = useState(false)

    const handleClear = (e: React.MouseEvent) => {
      e.stopPropagation()
      onValueChange?.('')
      setSearchTerm('')
    }

    // ─── Searchable mode (Popover-based) ───
    if (searchable) {
      const matches = options.filter((o) =>
        o.label.toLowerCase().includes(searchTerm.toLowerCase()),
      )
      const filteredOptions = matches.slice(0, maxResults)
      const hiddenCount = matches.length - filteredOptions.length
      const selectedOption = options.find(
        (o) => o.value.toString() === value?.toString(),
      )
      const selectedLabel = selectedOption?.label

      const handleSelect = (val: string) => {
        onValueChange?.(val)
        setOpen(false)
        setSearchTerm('')
      }

      return (
        <Popover.Root open={open} onOpenChange={setOpen}>
          <div className="relative w-full">
            <InfobulleSiCoupe>
              <Popover.Trigger asChild>
                <button
                  ref={ref}
                  type="button"
                  id={id}
                  aria-describedby={ariaDescribedBy}
                  aria-label={ariaLabel}
                  disabled={disabled}
                  className={cn(
                    'inline-flex w-full h-9 items-center justify-between rounded-md border border-border bg-background px-3 py-2 text-sm text-left cursor-pointer',
                    'focus:outline-none focus:ring-1 focus:ring-inset focus:ring-ring',
                    disabled
                      ? 'opacity-50 cursor-not-allowed'
                      : 'text-text-dark',
                    className,
                  )}
                >
                  <span
                    className={cn(
                      'flex items-center gap-2 min-w-0',
                      !selectedLabel && 'text-muted-foreground',
                      // La croix d'effacement se pose PAR-DESSUS le libelle, entre lui et le
                      // chevron : sans cette reserve, un libelle long lui passe dessous. Elle va
                      // sur le libelle, pas sur le bouton — un padding sur le bouton deplacerait
                      // le chevron sous la croix.
                      clearable && value && 'pr-6',
                    )}
                  >
                    {icon}
                    <ColorDot color={selectedOption?.color} />
                    <span data-libelle className="truncate">
                      {selectedLabel || placeholder}
                    </span>
                  </span>
                  <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-text-light" />
                </button>
              </Popover.Trigger>
            </InfobulleSiCoupe>

            {clearable && value && (
              <button
                type="button"
                tabIndex={-1}
                onClick={handleClear}
                className="absolute right-9 top-1/2 -translate-y-1/2 text-text-light hover:text-text cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={4}
              onWheel={(e) => e.stopPropagation()}
              className="z-[200] w-[var(--radix-popover-trigger-width)] rounded-md border border-border bg-popover shadow-md animate-in fade-in-0 slide-in-from-top-2"
            >
              <div className="relative p-2">
                <input
                  type="text"
                  placeholder="Rechercher..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full rounded border border-border pl-2 pr-7 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                />
                {searchTerm && (
                  <ClearButton
                    onClear={() => setSearchTerm('')}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2"
                  />
                )}
              </div>

              <ul className="p-1 max-h-52 overflow-y-auto">
                <SearchableOptions
                  options={filteredOptions}
                  emptyMessage={
                    options.length === 0 ? emptyMessage : 'Aucun résultat'
                  }
                  value={value}
                  onSelect={handleSelect}
                />
                {hiddenCount > 0 && (
                  <li className="px-2 py-1.5 text-xs text-text-light">
                    {hiddenCount} autres résultats, affinez la recherche
                  </li>
                )}
              </ul>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )
    }

    // ─── Standard mode (RadixSelect-based) ───
    return (
      <div className="relative w-full overflow-visible">
        <RadixSelect.Root
          key={value as string}
          value={value as string}
          onValueChange={onValueChange}
          disabled={disabled}
        >
          <InfobulleSiCoupe>
            <RadixSelect.Trigger
              ref={ref}
              id={id}
              aria-describedby={ariaDescribedBy}
              aria-label={ariaLabel}
              className={cn(
                'inline-flex w-full h-9 items-center justify-between rounded-md border border-border bg-background px-3 py-2 text-sm text-left',
                enroule(wrap).trigger,
                'focus:outline-none focus:ring-1 focus:ring-ring',
                disabled
                  ? 'opacity-50 cursor-not-allowed'
                  : 'cursor-pointer text-text-dark',
                className,
              )}
            >
              <RadixSelect.Value
                data-libelle
                placeholder={placeholder}
                className={cn(
                  enroule(wrap).value,
                  clearable && value !== '' && value !== undefined && 'pr-6',
                )}
              />
              <RadixSelect.Icon asChild>
                {/* Taille fixe : un libellé long ne doit pas écraser le chevron. */}
                <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-text-light" />
              </RadixSelect.Icon>
            </RadixSelect.Trigger>
          </InfobulleSiCoupe>

          <RadixSelect.Portal>
            <RadixSelect.Content
              id={id}
              position="popper"
              sideOffset={4}
              onWheel={(e) => e.stopPropagation()}
              className="z-[200] w-[var(--radix-select-trigger-width)] max-h-60 overflow-hidden rounded-md border border-border bg-popover shadow-md animate-in fade-in-0 slide-in-from-top-2"
            >
              <RadixSelect.Viewport className="p-1 max-h-60 overflow-y-auto">
                {options.length === 0 ? (
                  <div className="px-2 py-1.5 text-sm text-text-light">
                    {emptyMessage}
                  </div>
                ) : (
                  options.map((option) => (
                    <RadixSelect.Item
                      key={option.value}
                      value={option.value.toString()}
                      className="relative flex cursor-pointer select-none items-center rounded px-2 pr-7 py-1.5 text-sm text-text-dark outline-none hover:bg-primary/20 focus:bg-primary/20 data-[state=checked]:text-primary"
                    >
                      <RadixSelect.ItemText>
                        <span className="flex items-center gap-2">
                          <ColorDot color={option.color} />
                          {option.label}
                        </span>
                      </RadixSelect.ItemText>
                      <RadixSelect.ItemIndicator className="absolute right-2">
                        <Check className="h-4 w-4 text-primary" />
                      </RadixSelect.ItemIndicator>
                    </RadixSelect.Item>
                  ))
                )}
              </RadixSelect.Viewport>
            </RadixSelect.Content>
          </RadixSelect.Portal>
        </RadixSelect.Root>

        {clearable && value !== '' && value !== undefined && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-9 top-1/2 -translate-y-1/2 text-text-light hover:text-text cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    )
  },
)
Select.displayName = 'Select'

// ─── MultiSelect ─────────────────────────────────────────────────────────────

type MultiSelectOption = { value: string; label: string; color?: string }

interface MultiSelectProps {
  options: MultiSelectOption[]
  value: string[]
  onChange: (value: string[]) => void
  placeholder?: string
  emptyMessage?: string
  maxSelected?: number
  disabled?: boolean
  id?: string
  'aria-describedby'?: string
}

export function MultiSelect({
  options,
  value,
  onChange,
  placeholder,
  emptyMessage = 'Aucune option',
  maxSelected,
  disabled,
  id,
  'aria-describedby': ariaDescribedBy,
}: MultiSelectProps) {
  const [searchTerm, setSearchTerm] = useState('')

  const toggle = (val: string) => {
    if (disabled) {
      return
    }
    const isSelected = value.includes(val)
    if (isSelected) {
      onChange(value.filter((v) => v !== val))
    } else if (!maxSelected || value.length < maxSelected) {
      onChange([...value, val])
    } else if (maxSelected === 1) {
      onChange([val])
    }
  }

  const filteredOptions = options.filter((o) =>
    o.label.toLowerCase().includes(searchTerm.toLowerCase()),
  )
  const selectedOptions = filteredOptions.filter((o) => value.includes(o.value))
  const unselectedOptions = filteredOptions.filter(
    (o) => !value.includes(o.value),
  )

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          id={id}
          aria-describedby={ariaDescribedBy}
          type="button"
          disabled={disabled}
          className="inline-flex w-full h-9 items-center justify-between rounded-md border border-border bg-background px-3 py-2 text-sm text-left text-text-dark cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {/* Une seule ligne, alignée à gauche : dans une colonne étroite, les
          noms passaient à la ligne et se centraient. */}
          <span className="flex items-center gap-2 min-w-0 overflow-hidden whitespace-nowrap">
            {value.length === 0
              ? placeholder
              : options
                  .filter((o) => value.slice(0, 2).includes(o.value))
                  .map((o, i) => (
                    <span key={o.value} className="flex items-center gap-1.5">
                      <ColorDot color={o.color} />
                      {o.label}
                      {i === 0 && value.length > 1 ? ',' : ''}
                    </span>
                  ))}
            {value.length > 2 && `+${value.length - 2}`}
          </span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-text-light" />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align="start"
          onWheel={(e) => e.stopPropagation()}
          className="z-[200] w-[var(--radix-popover-trigger-width)] rounded-md border border-border bg-popover shadow-md"
        >
          <div className="relative p-2">
            <input
              type="text"
              placeholder="Rechercher..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded border border-border pl-2 pr-7 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
            {searchTerm && (
              <ClearButton
                onClear={() => setSearchTerm('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2"
              />
            )}
          </div>

          <ul className="p-1 max-h-52 overflow-y-auto">
            {filteredOptions.length === 0 && (
              <li className="px-2 py-1.5 text-sm text-text-light">
                {options.length === 0 ? emptyMessage : 'Aucun résultat'}
              </li>
            )}
            {selectedOptions.map((option) => (
              <li
                key={option.value}
                className="relative flex select-none items-center rounded text-sm hover:bg-primary/20"
              >
                <button
                  type="button"
                  onClick={() => toggle(option.value)}
                  className="cursor-pointer flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left"
                >
                  <span className="flex items-center gap-2">
                    <ColorDot color={option.color} />
                    {option.label}
                  </span>
                  <Check className="h-4 w-4 text-primary" />
                </button>
              </li>
            ))}

            {selectedOptions.length > 0 && unselectedOptions.length > 0 && (
              <hr className="my-1 border-t border-border" />
            )}

            {unselectedOptions.map((option) => (
              <li
                key={option.value}
                className="relative flex select-none items-center rounded text-sm hover:bg-primary/20"
              >
                <button
                  type="button"
                  onClick={() => toggle(option.value)}
                  className="cursor-pointer flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left"
                >
                  <span className="flex items-center gap-2">
                    <ColorDot color={option.color} />
                    {option.label}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
