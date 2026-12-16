import { cn } from '@etepea/ui/cn'
import { Input } from '@etepea/ui/input'
import { GripVertical, Pencil, Plus } from 'lucide-react'
import { type ComponentProps, type ReactNode, useRef, useState } from 'react'

interface SettingsCardProps {
  title: string
  onRename?: (title: string) => void
  renameLabel?: string
  inputLabel?: string
  count?: ReactNode
  actions?: ReactNode
  empty?: string
  footer?: ReactNode
  children?: ReactNode
}

export function EditableTitle({
  title,
  onRename,
  renameLabel,
  inputLabel,
  sousTitre,
}: {
  title: string
  onRename?: (title: string) => void
  renameLabel: string
  inputLabel: string
  // Titre de section dans une carte (h3 discret) plutôt que titre de carte.
  sousTitre?: boolean
}) {
  const Titre = sousTitre ? 'h3' : 'h2'
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const skipBlurCommit = useRef(false)

  const start = () => {
    skipBlurCommit.current = false
    setValue(title)
    setEditing(true)
  }

  const commit = () => {
    if (skipBlurCommit.current) {
      skipBlurCommit.current = false
      return
    }
    const trimmed = value.trim()
    setEditing(false)
    // Libellé vide refusé : on referme simplement sans rien envoyer.
    if (trimmed && trimmed !== title) {
      onRename?.(trimmed)
    }
  }

  if (editing) {
    return (
      <Input
        autoFocus
        aria-label={inputLabel}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          } else if (e.key === 'Escape') {
            skipBlurCommit.current = true
            setEditing(false)
          }
        }}
        onBlur={commit}
        className="h-8 max-w-xs font-semibold text-foreground"
      />
    )
  }

  return (
    <>
      <Titre
        data-testid={sousTitre ? undefined : 'carte-titre'}
        className={
          sousTitre
            ? 'truncate text-[13px] font-semibold text-text-light'
            : 'truncate text-base font-semibold text-foreground'
        }
      >
        {onRename ? (
          // Hors tabulation : le crayon est le chemin clavier.
          <button
            type="button"
            tabIndex={-1}
            className="max-w-full truncate text-left cursor-pointer"
            onClick={start}
          >
            {title}
          </button>
        ) : (
          title
        )}
      </Titre>
      {onRename && (
        <button
          type="button"
          aria-label={renameLabel}
          title={renameLabel}
          className="flex shrink-0 items-center justify-center w-6 h-6 rounded-md cursor-pointer hover:bg-muted"
          onClick={start}
        >
          <Pencil className="w-3.5 h-3.5 text-[#94a3b8]" />
        </button>
      )}
    </>
  )
}

export function SettingsCard({
  title,
  onRename,
  renameLabel = 'Renommer',
  inputLabel = 'Libellé',
  count,
  actions,
  empty,
  footer,
  children,
}: SettingsCardProps) {
  return (
    <section
      aria-label={title}
      className="bg-white border border-border rounded-[10px] overflow-hidden shrink-0"
    >
      <div className="flex items-center gap-3 pl-5 pr-3 py-3.5 border-b border-border">
        <div className="flex flex-1 items-center gap-2 min-w-0">
          <EditableTitle
            title={title}
            onRename={onRename}
            renameLabel={renameLabel}
            inputLabel={inputLabel}
          />
          {count !== undefined && (
            <span className="shrink-0 text-[13px] text-text-light">
              {count}
            </span>
          )}
        </div>
        {actions && <div className="flex items-center gap-0.5">{actions}</div>}
      </div>
      {empty ? (
        <p className="px-5 py-4 text-sm text-text-light">{empty}</p>
      ) : (
        children
      )}
      {footer}
    </section>
  )
}

export function CardFooterButton({
  children,
  className,
  ...props
}: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(
        'flex w-full h-[46px] items-center gap-2 px-5 text-left text-sm font-semibold text-primary cursor-pointer hover:bg-[#f8fafc]',
        className,
      )}
      {...props}
    >
      <Plus className="w-4 h-4" />
      {children}
    </button>
  )
}

export function SettingsRow({
  deleted,
  actions,
  children,
  drag,
  selected,
  onSelect,
  dropHint,
  dragging,
}: {
  deleted?: boolean
  actions?: ReactNode
  children: ReactNode
  // Ligne cliquable (ouvre un détail) ; la ligne choisie est surlignée.
  selected?: boolean
  onSelect?: () => void
  // Pendant un glisser : où l'élément atterrira (trait avant ou après la ligne), et la ligne déplacée.
  dropHint?: 'before' | 'after'
  dragging?: boolean
  // Gestionnaires de glisser-déposer : la ligne n'est déplaçable que s'ils sont fournis.
  drag?: Pick<
    ComponentProps<'li'>,
    'onDragStart' | 'onDragOver' | 'onDrop' | 'onDragEnd'
  >
}) {
  return (
    // Le clic sur la ligne double un bouton de la ligne : le clavier passe par ce bouton.
    // biome-ignore lint/a11y/useKeyWithClickEvents: chemin clavier porté par un bouton de la ligne
    <li
      draggable={!!drag && !deleted}
      {...drag}
      aria-current={selected ? 'true' : undefined}
      onClick={(e) => {
        // Les boutons de la ligne gardent leur propre action.
        if (!(e.target as Element).closest('button')) {
          onSelect?.()
        }
      }}
      className={cn(
        'relative grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-3 min-h-[52px] pl-3.5 pr-3 border-b border-muted',
        dragging && 'opacity-40 bg-[#f8fafc]',
        selected
          ? 'bg-primary/5 shadow-[inset_3px_0_0_var(--color-primary)]'
          : 'hover:bg-[#f8fafc]',
        onSelect && 'cursor-pointer',
      )}
    >
      {deleted ? (
        <span />
      ) : (
        <GripVertical
          aria-hidden="true"
          className="w-4 h-4 text-[#cbd5e1] cursor-grab"
        />
      )}
      <div className="flex items-center gap-2.5 min-w-0">{children}</div>
      <div className="flex items-center gap-0.5">{actions}</div>
      {dropHint && (
        <span
          aria-hidden="true"
          data-testid="repere-depot"
          className={cn(
            'pointer-events-none absolute left-2 right-2 z-10 h-0.5 rounded-full bg-primary',
            dropHint === 'before' ? '-top-px' : '-bottom-px',
          )}
        >
          <span className="absolute -left-1 -top-[3px] w-2 h-2 rounded-full border-2 border-primary bg-white" />
        </span>
      )}
    </li>
  )
}

// Image de glisser compacte (le libellé dans une pastille) au lieu de la capture de toute la ligne.
export function poserImageDeGlisser(
  dataTransfer: DataTransfer,
  libelle: string,
) {
  if (typeof dataTransfer.setDragImage !== 'function') {
    return
  }
  const pastille = document.createElement('div')
  pastille.textContent = libelle
  pastille.style.cssText =
    'position:fixed;top:-1000px;left:-1000px;padding:6px 12px;border-radius:8px;' +
    'background:#fff;border:1px solid var(--color-primary);color:#0f172a;' +
    'font:500 14px system-ui,sans-serif;box-shadow:0 8px 20px rgba(4,24,43,.18);white-space:nowrap'
  document.body.appendChild(pastille)
  dataTransfer.setDragImage(pastille, 16, 16)
  // Le navigateur a capturé l'image au moment de l'appel : la pastille peut partir.
  setTimeout(() => pastille.remove(), 0)
}
