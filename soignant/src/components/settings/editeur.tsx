import { cn } from '@etepea/ui/cn'
import { Input } from '@etepea/ui/input'
import { Switch } from '@etepea/ui/switch'
import {
  AlignLeft,
  Calendar,
  ChartNoAxesColumnIncreasing,
  ChevronRight,
  CircleAlert,
  CircleDot,
  CloudCheck,
  GripVertical,
  Hash,
  ListChecks,
  LoaderCircle,
  Lock,
  type LucideIcon,
  Pencil,
  Plus,
  Target,
  ToggleLeft,
  Type,
  X,
} from 'lucide-react'
import {
  type ComponentProps,
  type DragEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'

import { IconButton } from './iconButton.tsx'

/**
 * Briques communes aux éditeurs de formulaire (maquette 42a, 42b) : la fiche
 * patient et les modèles de diagnostic éducatif. Mêmes types de réponse, même
 * icône et même couleur pour chacun, mêmes lignes, même inspecteur à droite.
 */

// ---------- types de réponse

export type FamilleType =
  | 'court'
  | 'long'
  | 'choix'
  | 'multi'
  | 'ouiNon'
  | 'nombre'
  | 'echelle'
  | 'date'
  | 'competence'

// Une couleur par famille : texte en gris, choix en violet, nombres en vert, dates en ambre, compétences en rose.
const TONS = {
  texte: 'bg-slate-100 text-slate-600',
  choix: 'bg-violet-100 text-violet-700',
  nombre: 'bg-emerald-100 text-emerald-700',
  date: 'bg-amber-100 text-amber-700',
  competence: 'bg-pink-100 text-pink-700',
}

export const TYPES_FORMULAIRE: Record<
  FamilleType,
  { libelle: string; icone: LucideIcon; ton: string }
> = {
  court: { libelle: 'Texte court', icone: Type, ton: TONS.texte },
  long: { libelle: 'Texte long', icone: AlignLeft, ton: TONS.texte },
  choix: { libelle: 'Choix unique', icone: CircleDot, ton: TONS.choix },
  multi: { libelle: 'Choix multiple', icone: ListChecks, ton: TONS.choix },
  ouiNon: { libelle: 'Oui / Non', icone: ToggleLeft, ton: TONS.choix },
  nombre: { libelle: 'Nombre', icone: Hash, ton: TONS.nombre },
  echelle: {
    libelle: 'Échelle',
    icone: ChartNoAxesColumnIncreasing,
    ton: TONS.nombre,
  },
  date: { libelle: 'Date', icone: Calendar, ton: TONS.date },
  competence: { libelle: 'Compétence', icone: Target, ton: TONS.competence },
}

export function TypeIcone({
  type,
  taille = 'md',
  className,
}: {
  type: FamilleType
  taille?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const { icone: Icone, ton, libelle } = TYPES_FORMULAIRE[type]
  return (
    <span
      title={libelle}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-lg',
        ton,
        taille === 'sm' && 'size-6 [&_svg]:size-3.5',
        taille === 'md' && 'size-8 [&_svg]:size-4',
        taille === 'lg' && 'size-9 [&_svg]:size-[18px]',
        className,
      )}
    >
      <Icone aria-hidden="true" />
    </span>
  )
}

// Grille des types : modifiable (diagnostic) ou figée sur le type courant (fiche, après création).
export function ChoixDuType({
  types,
  valeur,
  disabled,
  onChange,
}: {
  types: { valeur: string; famille: FamilleType; aide?: string }[]
  valeur: string
  disabled?: boolean
  onChange?: (valeur: string) => void
}) {
  return (
    <fieldset aria-label="Type de réponse" className="grid grid-cols-2 gap-1.5">
      {types.map((t) => {
        const actif = t.valeur === valeur
        return (
          <button
            key={t.valeur}
            type="button"
            aria-pressed={actif}
            title={t.aide}
            disabled={disabled && !actif}
            onClick={() => !disabled && !actif && onChange?.(t.valeur)}
            className={cn(
              'flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[13px]',
              actif
                ? 'border-primary bg-primary/5 font-semibold text-foreground'
                : 'border-border text-text-dark',
              !disabled && !actif && 'cursor-pointer hover:border-primary/50',
              disabled && !actif && 'opacity-45',
            )}
          >
            <TypeIcone type={t.famille} taille="sm" />
            {TYPES_FORMULAIRE[t.famille].libelle}
          </button>
        )
      })}
    </fieldset>
  )
}

// ---------- marques d'un élément

export type Marque = 'verrouille' | 'clinique' | 'obligatoire'

const MARQUES: Record<
  Marque,
  { libelle: string; titre: string; classe: string; icone?: LucideIcon }
> = {
  verrouille: {
    libelle: 'Verrouillé',
    titre: 'Champ indispensable : il se déplace, mais ne se retire pas',
    classe: 'bg-muted text-[#475569]',
    icone: Lock,
  },
  clinique: {
    libelle: 'Clinique',
    titre: 'Contenu clinique : masqué aux rôles Secrétariat et Lecture',
    classe: 'bg-primary/10 text-primary-dark',
    icone: Lock,
  },
  obligatoire: {
    libelle: 'Obligatoire',
    titre: 'Doit être rempli',
    classe: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
}

export function MarqueElement({ marque }: { marque: Marque }) {
  const { libelle, titre, classe, icone: Icone } = MARQUES[marque]
  return (
    <span
      title={titre}
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium',
        classe,
      )}
    >
      {Icone && <Icone aria-hidden="true" className="size-3" />}
      {libelle}
    </span>
  )
}

// ---------- état d'enregistrement (en-tête)

export type EtatSauvegarde = 'enregistre' | 'en-cours' | 'a-corriger'

export function EtatEnregistrement({
  etat,
  message,
}: {
  etat: EtatSauvegarde
  message?: string
}) {
  return (
    <span
      aria-live="polite"
      className={cn(
        'flex items-center gap-1.5 text-[13px] whitespace-nowrap',
        etat === 'enregistre' && 'text-green-700',
        etat === 'en-cours' && 'text-text-light',
        etat === 'a-corriger' && 'text-destructive',
      )}
    >
      {etat === 'enregistre' && <CloudCheck className="size-4" />}
      {etat === 'en-cours' && <LoaderCircle className="size-4 animate-spin" />}
      {etat === 'a-corriger' && <CircleAlert className="size-4" />}
      {etat === 'enregistre' && 'Enregistré'}
      {etat === 'en-cours' && 'Enregistrement…'}
      {etat === 'a-corriger' && (message ?? 'Non enregistré')}
    </span>
  )
}

// ---------- sommaire (colonne de gauche)

export function SommaireSurtitre({ children }: { children: ReactNode }) {
  return (
    <p className="px-2.5 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wide text-[#94a3b8] first:pt-0">
      {children}
    </p>
  )
}

export function SommaireLigne({
  libelle,
  compte,
  courante,
  retiree,
  glissable,
  cible,
  aDeposer,
  ...props
}: Omit<ComponentProps<'button'>, 'children'> & {
  libelle: string
  compte?: ReactNode
  courante?: boolean
  retiree?: boolean
  glissable?: boolean
  // Pendant un glisser : la ligne survolée, et si l'on y dépose un élément (plutôt qu'on la réordonne).
  cible?: boolean
  aDeposer?: boolean
}) {
  return (
    <button
      type="button"
      aria-current={courante ? 'true' : undefined}
      draggable={glissable}
      {...props}
      className={cn(
        'flex w-full items-center gap-2 rounded-lg border border-transparent px-2.5 py-1.5 text-left text-sm cursor-pointer',
        courante
          ? 'bg-primary/10 font-semibold text-primary-dark'
          : 'text-text-dark hover:bg-muted',
        retiree && 'text-text-light line-through',
        cible && aDeposer && 'border-dashed border-primary bg-primary/5',
        cible && !aDeposer && 'border-t-primary',
      )}
    >
      <GripVertical
        aria-hidden="true"
        className={cn(
          'size-3.5 shrink-0 text-[#cbd5e1]',
          glissable ? 'cursor-grab' : 'invisible',
        )}
      />
      <span className="flex-1 truncate">{libelle}</span>
      {cible && aDeposer ? (
        <span className="text-[11px] font-semibold text-primary-dark">
          Déposer ici
        </span>
      ) : (
        <span
          className={cn(
            'shrink-0 text-xs font-medium tabular-nums',
            courante ? 'text-primary' : 'text-[#94a3b8]',
          )}
        >
          {compte}
        </span>
      )}
    </button>
  )
}

export function SommaireAjouter({
  children,
  ...props
}: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      {...props}
      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-semibold text-primary cursor-pointer hover:bg-primary/5"
    >
      <Plus className="size-4" />
      {children}
    </button>
  )
}

// ---------- carte du conteneur ouvert (colonne du centre)

// Texte modifiable en place : Entrée ou la perte de focus enregistrent, Échap annule, vide refusé.
export function TexteModifiable({
  valeur,
  onChange,
  libelleChamp,
  libelleBouton,
  placeholder,
  className,
  champClassName,
  testId,
  children,
}: {
  testId?: string
  valeur: string
  onChange?: (valeur: string) => void
  libelleChamp: string
  libelleBouton: string
  placeholder?: string
  className?: string
  champClassName?: string
  children?: ReactNode
}) {
  const [edition, setEdition] = useState(false)
  const [saisie, setSaisie] = useState('')
  const ignorerPerte = useRef(false)

  const commencer = () => {
    ignorerPerte.current = false
    setSaisie(valeur)
    setEdition(true)
  }
  const valider = () => {
    if (ignorerPerte.current) {
      ignorerPerte.current = false
      return
    }
    setEdition(false)
    const net = saisie.trim()
    if (net && net !== valeur) {
      onChange?.(net)
    }
  }

  if (edition) {
    return (
      <Input
        autoFocus
        aria-label={libelleChamp}
        value={saisie}
        placeholder={placeholder}
        onChange={(e) => setSaisie(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          } else if (e.key === 'Escape') {
            ignorerPerte.current = true
            setEdition(false)
          }
        }}
        onBlur={valider}
        className={cn('h-8 max-w-xs', champClassName)}
      />
    )
  }
  if (!onChange) {
    return (
      <span data-testid={testId} className={className}>
        {children ?? valeur}
      </span>
    )
  }
  return (
    <>
      {/* Hors tabulation : le crayon est le chemin clavier. */}
      <span data-testid={testId} className="min-w-0 truncate">
        <button
          type="button"
          tabIndex={-1}
          onClick={commencer}
          className={cn(
            'max-w-full truncate text-left cursor-pointer',
            className,
          )}
        >
          {children ?? valeur}
        </button>
      </span>
      <button
        type="button"
        aria-label={libelleBouton}
        title={libelleBouton}
        onClick={commencer}
        className="flex size-6 shrink-0 items-center justify-center rounded-md cursor-pointer hover:bg-muted"
      >
        <Pencil aria-hidden="true" className="size-3.5 text-[#94a3b8]" />
      </button>
    </>
  )
}

export function CarteConteneur({
  libelle,
  titre,
  meta,
  actions,
  vide,
  pied,
  children,
}: {
  libelle: string
  titre: ReactNode
  meta?: ReactNode
  actions?: ReactNode
  vide?: string
  pied?: ReactNode
  children?: ReactNode
}) {
  return (
    <section
      aria-label={libelle}
      className="min-w-0 overflow-hidden rounded-xl border border-border bg-white"
    >
      <div className="flex items-center gap-3 border-b border-border py-3 pr-3 pl-[18px]">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex min-w-0 items-center gap-2 text-[17px] font-bold text-foreground">
            {titre}
          </div>
          {meta && (
            <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-text-light">
              {meta}
            </div>
          )}
        </div>
        {actions && <div className="flex items-center gap-0.5">{actions}</div>}
      </div>
      {vide ? (
        <p className="px-5 py-4 text-sm text-text-light">{vide}</p>
      ) : (
        <ul className="flex flex-col gap-0.5 p-2">{children}</ul>
      )}
      {pied}
    </section>
  )
}

export function PiedAjouter({ children, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      {...props}
      className="flex w-full items-center gap-2 px-[18px] pt-1 pb-3.5 text-left text-sm font-semibold text-primary cursor-pointer hover:text-primary-dark"
    >
      <Plus className="size-4" />
      {children}
    </button>
  )
}

export type GlisserLigne = Pick<
  ComponentProps<'li'>,
  'onDragStart' | 'onDragOver' | 'onDrop' | 'onDragEnd'
>

function IconeElement({
  type,
  retiree,
}: {
  type?: FamilleType
  retiree?: boolean
}) {
  return type ? (
    <TypeIcone type={type} className={cn(retiree && 'opacity-50')} />
  ) : (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-[#94a3b8]">
      <Lock aria-hidden="true" className="size-4" />
    </span>
  )
}

function BoutonOuvrir({
  libelle,
  onOuvrir,
}: {
  libelle: string
  onOuvrir?: () => void
}) {
  return onOuvrir ? (
    <IconButton
      label={`Détail de ${libelle}`}
      onClick={(e) => {
        e.stopPropagation()
        onOuvrir()
      }}
    >
      <ChevronRight className="size-4" />
    </IconButton>
  ) : null
}

function TexteElement({
  libelle,
  apercu,
  type,
  retiree,
}: {
  libelle: string
  apercu?: ReactNode
  type?: FamilleType
  retiree?: boolean
}) {
  const libelleType = type ? TYPES_FORMULAIRE[type].libelle : undefined
  return (
    <div className="min-w-0 flex-1">
      <div
        className={cn(
          'truncate text-[15px] font-semibold',
          retiree ? 'text-text-light' : 'text-foreground',
        )}
      >
        {libelle}
      </div>
      {apercu && (
        <div className="truncate text-[13px] text-text-light">{apercu}</div>
      )}
      {/* Le type se lit à l'icône ; en clair pour les lecteurs d'écran quand l'aperçu ne le dit pas. */}
      {libelleType && apercu !== libelleType && (
        <span className="sr-only">{libelleType}</span>
      )}
    </div>
  )
}

// Une ligne d'élément : poignée, type, libellé et aperçu des réponses, marques, ouverture.
export function LigneElement({
  libelle,
  apercu,
  type,
  marques = [],
  selectionnee,
  retiree,
  glisser,
  repere,
  enDeplacement,
  onOuvrir,
  actions,
}: {
  libelle: string
  apercu?: ReactNode
  type?: FamilleType
  marques?: Marque[]
  selectionnee?: boolean
  retiree?: boolean
  glisser?: GlisserLigne
  repere?: 'before' | 'after'
  enDeplacement?: boolean
  onOuvrir?: () => void
  // Remplace le chevron d'ouverture (Restaurer, par exemple).
  actions?: ReactNode
}) {
  return (
    // Le clic sur la ligne double le bouton d'ouverture : le clavier passe par lui.
    // biome-ignore lint/a11y/useKeyWithClickEvents: chemin clavier porté par le bouton de la ligne
    <li
      draggable={!!glisser && !retiree}
      {...glisser}
      aria-current={selectionnee ? 'true' : undefined}
      onClick={retiree ? undefined : onOuvrir}
      className={cn(
        'relative flex items-center gap-3 rounded-[10px] border py-2 pr-2 pl-1.5',
        selectionnee
          ? 'border-primary/40 bg-[#f5f8ff]'
          : 'border-transparent hover:bg-[#f8fafc]',
        onOuvrir && !retiree && 'cursor-pointer',
        enDeplacement && 'opacity-40',
      )}
    >
      <GripVertical
        aria-hidden="true"
        className={cn(
          'size-4 shrink-0 text-[#cbd5e1]',
          glisser && !retiree ? 'cursor-grab' : 'invisible',
        )}
      />
      <IconeElement type={type} retiree={retiree} />
      <TexteElement
        libelle={libelle}
        apercu={apercu}
        type={type}
        retiree={retiree}
      />
      <span className="flex shrink-0 items-center gap-1.5 empty:hidden">
        {marques.map((m) => (
          <MarqueElement key={m} marque={m} />
        ))}
      </span>
      {actions ?? (
        <BoutonOuvrir
          libelle={libelle}
          onOuvrir={retiree ? undefined : onOuvrir}
        />
      )}
      {repere && (
        <span
          aria-hidden="true"
          data-testid="repere-depot"
          className={cn(
            'pointer-events-none absolute right-2 left-2 z-10 h-0.5 rounded-full bg-primary',
            repere === 'before' ? '-top-px' : '-bottom-px',
          )}
        />
      )}
    </li>
  )
}

// ---------- inspecteur (colonne de droite)

export function Inspecteur({
  type,
  titre,
  sousTitre,
  libelle,
  onFermer,
  pied,
  children,
}: {
  type?: FamilleType
  titre?: string
  sousTitre?: string
  libelle: string
  onFermer?: () => void
  pied?: ReactNode
  children?: ReactNode
}) {
  return (
    <aside
      aria-label={libelle}
      className="flex min-w-0 flex-col self-start overflow-hidden rounded-xl border border-border bg-white"
    >
      {titre === undefined ? (
        children
      ) : (
        <>
          <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
            {type ? (
              <TypeIcone type={type} taille="lg" />
            ) : (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-[#94a3b8]">
                <Lock aria-hidden="true" className="size-4" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-[15px] font-bold text-foreground">
                {titre}
              </h2>
              {sousTitre && (
                <p className="truncate text-xs text-text-light">{sousTitre}</p>
              )}
            </div>
            {onFermer && (
              <IconButton label="Fermer le détail" onClick={onFermer}>
                <X className="size-4" />
              </IconButton>
            )}
          </div>
          {children}
          {pied && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
              {pied}
            </div>
          )}
        </>
      )}
    </aside>
  )
}

export function InspecteurVide({ children }: { children: ReactNode }) {
  return <p className="px-4 py-4 text-sm text-text-light">{children}</p>
}

export function InspecteurBloc({
  titre,
  children,
}: {
  titre: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-muted px-4 py-3.5 last:border-b-0">
      <p className="text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">
        {titre}
      </p>
      {children}
    </div>
  )
}

export function OptionInterrupteur({
  id,
  libelle,
  description,
  checked,
  disabled,
  onChange,
}: {
  id: string
  libelle: string
  description: ReactNode
  checked: boolean
  disabled?: boolean
  onChange?: (checked: boolean) => void
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Switch
        id={id}
        className="mt-0.5"
        checked={checked}
        disabled={disabled}
        aria-describedby={`${id}-aide`}
        onCheckedChange={(v) => onChange?.(v)}
      />
      <div className="flex flex-col">
        <label
          htmlFor={id}
          className="text-sm font-semibold text-foreground cursor-pointer"
        >
          {libelle}
        </label>
        <span
          id={`${id}-aide`}
          className="text-xs leading-snug text-text-light"
        >
          {description}
        </span>
      </div>
    </div>
  )
}

// ---------- réponses d'un choix

type Reponse = { id: string; libelle: string }

// Réponses d'un choix : renommer en place (perte de focus), retirer, glisser pour réordonner, ajouter.
export function ListeReponses({
  reponses,
  disabled,
  onRenommer,
  onRetirer,
  onAjouter,
  onReordonner,
}: {
  reponses: Reponse[]
  disabled?: boolean
  onRenommer: (id: string, libelle: string) => void
  onRetirer: (id: string) => void
  onAjouter: (libelle: string) => void
  onReordonner: (ids: string[]) => void
}) {
  const [nouvelle, setNouvelle] = useState('')
  const [glissee, setGlissee] = useState<string | null>(null)

  const deposer = (cible: string) => {
    if (!glissee || glissee === cible) {
      return
    }
    const ids = reponses.map((r) => r.id).filter((id) => id !== glissee)
    ids.splice(ids.indexOf(cible), 0, glissee)
    onReordonner(ids)
  }

  const ajouter = () => {
    const net = nouvelle.trim()
    if (net) {
      onAjouter(net)
      setNouvelle('')
    }
  }

  return (
    <ul aria-label="Réponses" className="flex flex-col gap-1.5">
      {reponses.map((r, rang) => (
        <li
          key={r.id}
          draggable={!disabled}
          onDragStart={(e: DragEvent) => {
            e.dataTransfer.effectAllowed = 'move'
            setGlissee(r.id)
          }}
          onDragOver={(e) => glissee && e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            deposer(r.id)
            setGlissee(null)
          }}
          onDragEnd={() => setGlissee(null)}
          className={cn(
            'flex items-center gap-1.5 rounded-md border border-border pl-1.5',
            glissee === r.id && 'opacity-40',
          )}
        >
          <GripVertical
            aria-hidden="true"
            className={cn(
              'size-3.5 shrink-0 text-[#cbd5e1]',
              !disabled && 'cursor-grab',
            )}
          />
          <ReponseModifiable
            reponse={r}
            rang={rang + 1}
            disabled={disabled}
            onRenommer={onRenommer}
          />
          {!disabled && (
            <IconButton
              label={`Retirer la réponse ${r.libelle}`}
              onClick={() => onRetirer(r.id)}
            >
              <X className="size-3.5" />
            </IconButton>
          )}
        </li>
      ))}
      {!disabled && (
        <li className="flex items-center gap-2">
          <Plus aria-hidden="true" className="ml-1.5 size-4 text-primary" />
          <Input
            aria-label="Nouvelle réponse"
            placeholder="Ajouter une réponse…"
            value={nouvelle}
            className="h-8 border-dashed"
            onChange={(e) => setNouvelle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                ajouter()
              }
            }}
            onBlur={ajouter}
          />
        </li>
      )}
    </ul>
  )
}

function ReponseModifiable({
  reponse,
  rang,
  disabled,
  onRenommer,
}: {
  reponse: Reponse
  rang: number
  disabled?: boolean
  onRenommer: (id: string, libelle: string) => void
}) {
  const [saisie, setSaisie] = useState(reponse.libelle)
  useEffect(() => setSaisie(reponse.libelle), [reponse.libelle])
  const valider = () => {
    const net = saisie.trim()
    if (!net) {
      setSaisie(reponse.libelle)
    } else if (net !== reponse.libelle) {
      onRenommer(reponse.id, net)
    }
  }
  return (
    <input
      aria-label={`Réponse ${rang}`}
      value={saisie}
      disabled={disabled}
      onChange={(e) => setSaisie(e.target.value)}
      onBlur={valider}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none disabled:text-text-light"
    />
  )
}

// ---------- mise en page

// Sommaire, carte, inspecteur : trois colonnes dès qu'il y a la place.
export function GrilleEditeur({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[232px_minmax(0,1fr)_340px]">
      {children}
    </div>
  )
}

// Valeur saisie qui s'enregistre seule : après une pause de frappe, et à la perte de focus.
export function useSaisieDifferee(
  valeur: string,
  enregistrer: (valeur: string) => void,
  delai = 700,
) {
  const [saisie, setSaisie] = useState(valeur)
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined)
  const derniere = useRef(valeur)
  const enregistrerRef = useRef(enregistrer)
  enregistrerRef.current = enregistrer

  useEffect(() => {
    setSaisie(valeur)
    derniere.current = valeur
  }, [valeur])

  const vider = (v: string) => {
    clearTimeout(minuteur.current)
    if (v !== derniere.current) {
      derniere.current = v
      enregistrerRef.current(v)
    }
  }
  // En partant (autre élément choisi), ce qui reste part aussi.
  const saisieRef = useRef(saisie)
  saisieRef.current = saisie
  useEffect(
    () => () => {
      clearTimeout(minuteur.current)
      if (saisieRef.current !== derniere.current) {
        enregistrerRef.current(saisieRef.current)
      }
    },
    [],
  )

  return {
    saisie,
    changer: (v: string) => {
      setSaisie(v)
      clearTimeout(minuteur.current)
      minuteur.current = setTimeout(() => vider(v), delai)
    },
    valider: () => vider(saisie),
  }
}
