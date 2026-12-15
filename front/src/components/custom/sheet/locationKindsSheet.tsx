import { useQueryClient } from '@tanstack/react-query'
import {
  Check,
  ChevronDown,
  ChevronUp,
  DoorOpen,
  GripVertical,
  Plus,
  Search,
  Tags,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import type React from 'react'
import { useRef, useState } from 'react'

import { LocationApi } from '@/api/location.api.ts'
import { TONS, type TonEtiquette } from '@/components/table/etiquette.tsx'
import { LOCATION } from '@/constants/process.constant.ts'
import { TOAST_SEVERITY } from '@/constants/ui.constant.ts'
import { useToast } from '@/hooks/useToast.ts'
import { cn } from '@/libs/utils.ts'
import { tonDuType } from '../../../constants/location.constant.ts'
import {
  useLocationKinds,
  useLocationQueries,
} from '../../../queries/useLocation.ts'
import type { Location, LocationKindEdit } from '../../../types/location.ts'
import { Button } from '../../ui/button.tsx'
import { Input } from '../../ui/input.tsx'
import {
  PopoverContent,
  PopoverRoot,
  PopoverTrigger,
} from '../../ui/popover.tsx'
import { Surtitre } from '../../ui/surtitre.tsx'
import { EditSheet } from './editSheet.tsx'

export const SUGGESTIONS_TYPES = [
  'Plateau technique',
  'Salle de groupe',
  'Atelier',
  'Bureau de consultation',
  'Balnéothérapie',
  'Salle de réunion',
]

type Ligne = Omit<LocationKindEdit, 'ton'> & {
  cle: number
  supprime?: boolean
  ton?: TonEtiquette
}

const TONS_CHOIX: { ton: TonEtiquette; nom: string }[] = [
  { ton: 'primaire', nom: 'Bleu' },
  { ton: 'succes', nom: 'Vert' },
  { ton: 'alerte', nom: 'Ambre' },
  { ton: 'neutre', nom: 'Gris' },
  { ton: 'rose', nom: 'Rose' },
  { ton: 'temporaire', nom: 'Framboise' },
  { ton: 'danger', nom: 'Rouge' },
]

// Salle → ligne de type (par sa clé, pour suivre un renommage), ou null : sans type.
type Affectation = Record<string, number | null>

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

// Monté à chaque ouverture : la liste part des types tels qu'ils sont. Rien n'est écrit avant
// « Enregistrer » : un retrait reste visible (barré, « Garder ») jusque-là, car le back retire
// alors ce type à toutes ses salles.
function LocationKindsSheet({ onClose }: { onClose: () => void }) {
  const { kinds, tonDe, saveKinds } = useLocationKinds()
  const { locations = [] } = useLocationQueries(false)
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [lignes, setLignes] = useState<Ligne[]>(() =>
    kinds.map((name, cle) => ({ name, from: name, cle, ton: tonDe(name) })),
  )
  // Les salles ajoutées ou retirées d'un type ne s'écrivent qu'à « Enregistrer » : seules
  // les salles touchées figurent ici, les autres gardent le type lu sur le serveur.
  const origine = (l: Location) => (l.kind ? kinds.indexOf(l.kind) : null)
  const [affectation, setAffectation] = useState<Affectation>({})
  const [ouverts, setOuverts] = useState<Set<number>>(new Set())
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string>()
  const [glisse, setGlisse] = useState<number | null>(null)
  const nouvelle = useRef<number | null>(null)

  const cleDe = (l: Location) =>
    l.id in affectation ? (affectation[l.id] ?? null) : origine(l)
  const sallesDe = (cle: number) => locations.filter((l) => cleDe(l) === cle)
  const visibles = lignes.filter((l) => !l.supprime)
  const ordre = visibles.map((l) => l.name.trim())
  const actives = new Set(visibles.map((l) => l.cle))
  const sansType = locations.filter((l) => {
    const cle = cleDe(l)
    return cle === null || cle === -1 || !actives.has(cle)
  }).length
  const nomDe = (cle: number | null) =>
    lignes.find((l) => l.cle === cle && !l.supprime)?.name.trim() || null

  const affecter = (id: string, cle: number | null) =>
    setAffectation((a) => ({ ...a, [id]: cle }))
  const basculer = (cle: number) =>
    setOuverts((o) => {
      const n = new Set(o)
      if (n.has(cle)) {
        n.delete(cle)
      } else {
        n.add(cle)
      }
      return n
    })

  const changer = (cle: number, patch: Partial<Ligne>) =>
    setLignes((l) => l.map((x) => (x.cle === cle ? { ...x, ...patch } : x)))

  const ajouter = (name = '') => {
    const cle = Date.now()
    nouvelle.current = name ? null : cle
    setLignes((l) => [...l, { name, cle }])
  }

  const retirer = (ligne: Ligne) =>
    ligne.from
      ? changer(ligne.cle, { supprime: true })
      : setLignes((l) => l.filter((x) => x.cle !== ligne.cle))

  const deplacer = (de: number, vers: number) =>
    setLignes((l) => {
      const copie = [...l]
      const [x] = copie.splice(de, 1)
      if (x) {
        copie.splice(vers, 0, x)
      }
      return copie
    })

  const enregistrer = async () => {
    const propres = visibles.map(({ name, from, ton }) => ({
      name: name.trim(),
      from,
      ton: ton ?? tonDuType(ordre, name.trim()),
    }))
    if (propres.some((k) => !k.name)) {
      setErreur('Chaque type a besoin d’un nom.')
      return
    }
    if (new Set(propres.map((k) => k.name)).size !== propres.length) {
      setErreur('Deux types portent le même nom.')
      return
    }
    // D'abord les types (renommages, retraits, nouveaux), puis les salles déplacées : un type
    // tout juste créé doit exister quand une salle le reçoit.
    const deplacees = locations.filter((l) => cleDe(l) !== origine(l))
    setEnCours(true)
    try {
      await saveKinds.mutateAsync(propres)
      await Promise.all(
        deplacees.map((l) =>
          LocationApi.update({ id: l.id, kind: nomDe(cleDe(l)) }),
        ),
      )
      onClose()
    } catch (e) {
      toast({
        title: 'Les salles n’ont pas toutes changé de type',
        message: e instanceof Error ? e.message : undefined,
        severity: TOAST_SEVERITY.ERROR,
      })
    } finally {
      setEnCours(false)
      if (deplacees.length) {
        await queryClient.invalidateQueries({ queryKey: [LOCATION.GET_ALL] })
      }
    }
  }

  const suggestions = SUGGESTIONS_TYPES.filter((s) => !ordre.includes(s))

  return (
    <EditSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Types de salle"
      icone={Tags}
      description="Proposés dans la fiche d'une salle et dans le filtre de l'occupation."
      onSave={enregistrer}
      saving={enCours}
    >
      <div className="grid grid-cols-2 gap-2.5">
        <Chiffre libelle="Types" valeur={visibles.length} />
        <Chiffre
          libelle="Salles sans type"
          valeur={sansType}
          alerte={sansType > 0}
        />
      </div>

      {visibles.length === 0 && (
        <div className="flex flex-col items-center gap-2 px-4 pt-4 text-center text-text-light">
          <Tags aria-hidden="true" className="h-7 w-7" />
          <p className="m-0 text-[15px] font-semibold text-text-dark">
            Aucun type de salle
          </p>
          <p className="m-0 max-w-[330px] text-[13px] leading-snug text-pretty">
            Les types servent à filtrer l'occupation des salles et à repérer une
            salle trop petite pour un créneau.
          </p>
        </div>
      )}

      {visibles.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5 pr-[42px] pl-12">
            <Surtitre className="flex-1">Nom, dans l'ordre des listes</Surtitre>
            <Surtitre className="w-[92px] px-1.5">Salles</Surtitre>
          </div>
          {lignes.map((ligne, i) =>
            ligne.supprime ? (
              <LigneRetiree
                key={ligne.cle}
                nom={ligne.from ?? ligne.name}
                salles={sallesDe(ligne.cle).map((s) => s.name)}
                onGarder={() => changer(ligne.cle, { supprime: false })}
              />
            ) : (
              <LigneType
                key={ligne.cle}
                ligne={ligne}
                index={i}
                dernier={i === lignes.length - 1}
                ton={ligne.ton ?? tonDuType(ordre, ligne.name.trim())}
                onTon={(ton) => changer(ligne.cle, { ton })}
                nombre={sallesDe(ligne.cle).length}
                ouvert={ouverts.has(ligne.cle)}
                onBasculer={() => basculer(ligne.cle)}
                glisse={glisse}
                onGlisse={setGlisse}
                onDeplacer={deplacer}
                onNom={(name) => changer(ligne.cle, { name })}
                onRetirer={() => retirer(ligne)}
                aFocaliser={nouvelle.current === ligne.cle}
                onFocalise={() => {
                  nouvelle.current = null
                }}
              >
                <SallesDuType
                  nomType={ligne.name.trim() || 'ce type'}
                  cle={ligne.cle}
                  locations={locations}
                  cleDe={cleDe}
                  nomDe={nomDe}
                  origine={origine}
                  onAffecter={affecter}
                />
              </LigneType>
            ),
          )}
        </div>
      )}

      {kinds.length === 0 && suggestions.length > 0 && (
        <div className="flex flex-col gap-2">
          <Surtitre>Suggestions</Surtitre>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => ajouter(s)}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 text-[13px] text-text-dark hover:bg-muted"
              >
                <Plus aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => ajouter()}
        className="flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg border-[1.5px] border-dashed border-border-dark px-3 text-sm font-medium text-primary hover:bg-primary/5"
      >
        <Plus aria-hidden="true" className="h-4 w-4" />
        Ajouter un type
      </button>

      {(lignes.some(
        (l) => l.supprime || (l.from && l.name.trim() !== l.from),
      ) ||
        locations.some((l) => cleDe(l) !== origine(l))) && (
        <p className="m-0 rounded-lg border border-border bg-surface-douce px-3 py-2 text-[12.5px] leading-snug text-text-dark">
          Rien n'est modifié avant « Enregistrer ». Un type renommé suit ses
          salles ; un type supprimé laisse ses salles sans type ; une salle n'a
          qu'un type, en choisir une qui en a déjà un la déplace.
        </p>
      )}

      {erreur && <p className="text-sm text-destructive">{erreur}</p>}
    </EditSheet>
  )
}

function LigneType({
  ligne,
  index: i,
  dernier,
  ton,
  nombre,
  glisse,
  onGlisse,
  onDeplacer,
  onNom,
  onRetirer,
  aFocaliser,
  onFocalise,
  ouvert,
  onBasculer,
  onTon,
  children,
}: {
  onTon: (ton: TonEtiquette) => void
  ouvert: boolean
  onBasculer: () => void
  children: React.ReactNode
  ligne: Ligne
  index: number
  dernier: boolean
  ton: TonEtiquette
  nombre: number
  glisse: number | null
  onGlisse: (i: number | null) => void
  onDeplacer: (de: number, vers: number) => void
  onNom: (name: string) => void
  onRetirer: () => void
  aFocaliser: boolean
  onFocalise: () => void
}) {
  const nom = ligne.name || 'ce type'
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: cible du glisser-déposer ; le clavier passe par la poignée.
    <div
      onDragOver={(e) => {
        e.preventDefault()
        if (glisse !== null && glisse !== i) {
          onDeplacer(glisse, i)
          onGlisse(i)
        }
      }}
      onDrop={(e) => e.preventDefault()}
      className={cn(
        'group flex flex-col rounded-lg',
        ouvert && 'border border-primary/25 bg-primary/[0.03] pb-2.5',
        glisse === i &&
          'bg-primary/5 outline-1 outline-dashed outline-primary/40',
      )}
    >
      <div className="flex items-center gap-2.5 py-1 pr-1 pl-0.5">
        <button
          type="button"
          draggable
          onDragStart={() => onGlisse(i)}
          onDragEnd={() => onGlisse(null)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && i > 0) {
              e.preventDefault()
              onDeplacer(i, i - 1)
            }
            if (e.key === 'ArrowDown' && !dernier) {
              e.preventDefault()
              onDeplacer(i, i + 1)
            }
          }}
          aria-label={`Déplacer ${nom} (flèches haut et bas)`}
          className="cursor-grab rounded p-0.5 text-[#cbd5e1] hover:text-text-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <ChoixCouleur nom={nom} ton={ton} onTon={onTon} />
        <Input
          value={ligne.name}
          onChange={(e) => onNom(e.target.value)}
          aria-label={`Type ${i + 1}`}
          placeholder="Nom du type"
          ref={
            aFocaliser
              ? (el: HTMLInputElement | null) => {
                  if (el) {
                    el.focus()
                    onFocalise()
                  }
                }
              : undefined
          }
          className="flex-1"
        />
        <button
          type="button"
          onClick={onBasculer}
          aria-expanded={ouvert}
          aria-label={`Salles de ${nom} : ${nombre ? pluriel(nombre, 'salle') : 'aucune'}`}
          className={cn(
            'flex w-[92px] cursor-pointer items-center justify-start gap-1 whitespace-nowrap rounded-md px-1.5 py-1 text-[13px] hover:bg-primary/5',
            ouvert ? 'font-semibold text-primary' : 'text-text-light',
          )}
        >
          <DoorOpen
            aria-hidden="true"
            className={cn(
              'h-3.5 w-3.5',
              ouvert ? 'text-primary' : 'text-[#94a3b8]',
            )}
          />
          <span className="flex-1 text-left">
            {nombre ? pluriel(nombre, 'salle') : 'aucune'}
          </span>
          {ouvert ? (
            <ChevronUp aria-hidden="true" className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown
              aria-hidden="true"
              className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100"
            />
          )}
        </button>
        <Button
          type="button"
          variant="icon-danger"
          size="icon-md"
          aria-label={`Supprimer ${nom}`}
          onClick={onRetirer}
          className="text-[#cbd5e1] group-hover:text-[#dc2626] focus-visible:text-[#dc2626]"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
      <Renommage ligne={ligne} nombre={nombre} />
      {ouvert && children}
    </div>
  )
}

function SallesDuType({
  nomType,
  cle,
  locations,
  cleDe,
  nomDe,
  origine,
  onAffecter,
}: {
  nomType: string
  cle: number
  locations: Location[]
  cleDe: (l: Location) => number | null
  nomDe: (cle: number | null) => string | null
  origine: (l: Location) => number | null
  onAffecter: (id: string, cle: number | null) => void
}) {
  const [recherche, setRecherche] = useState('')
  const siennes = locations.filter((l) => cleDe(l) === cle)
  const filtre = recherche.trim().toLocaleLowerCase('fr')
  const choix = locations.filter((l) =>
    l.name.toLocaleLowerCase('fr').includes(filtre),
  )
  // Décocher rend à la salle son type d'origine, ou la laisse sans type si c'était celui-ci.
  const basculer = (l: Location) => {
    const avant = origine(l)
    if (cleDe(l) === cle) {
      onAffecter(l.id, avant === cle ? null : avant)
    } else {
      onAffecter(l.id, cle)
    }
  }
  return (
    <div className="flex flex-wrap gap-1.5 pt-1.5 pr-2 pl-[46px]">
      {siennes.map((l) => {
        const ajoutee = origine(l) !== cle
        return (
          <span
            key={l.id}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-md border pr-1 pl-2.5 text-[13px]',
              ajoutee
                ? 'border-blue-200 bg-blue-50 text-primary'
                : 'border-border bg-white text-text-dark',
            )}
          >
            <DoorOpen
              aria-hidden="true"
              className="h-3.5 w-3.5 text-[#94a3b8]"
            />
            {l.name}
            <button
              type="button"
              aria-label={`Retirer ${l.name} de ${nomType}`}
              onClick={() => onAffecter(l.id, null)}
              className="cursor-pointer rounded p-0.5 text-[#94a3b8] hover:bg-muted hover:text-text-dark"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        )
      })}
      <PopoverRoot onOpenChange={() => setRecherche('')}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border-[1.5px] border-dashed border-blue-300 px-2.5 text-[13px] font-semibold text-primary hover:bg-primary/5"
          >
            <Plus aria-hidden="true" className="h-3.5 w-3.5" />
            Ajouter une salle
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[360px] p-1.5">
          <Input
            iconLeft={<Search className="h-4 w-4" />}
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Chercher une salle…"
            aria-label="Chercher une salle"
            className="mb-1"
          />
          <div className="max-h-64 overflow-y-auto">
            {choix.length === 0 && (
              <p className="m-0 px-2 py-3 text-center text-sm text-text-light">
                Aucune salle trouvée
              </p>
            )}
            {choix.map((l) => {
              const coche = cleDe(l) === cle
              const autre = coche ? null : nomDe(cleDe(l))
              return (
                <button
                  key={l.id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={coche}
                  onClick={() => basculer(l)}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-2.5 rounded px-2 py-1.5 text-left text-sm hover:bg-primary/10',
                    coche && 'bg-primary/5',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                      coche
                        ? 'border-primary bg-primary'
                        : 'border-border-dark',
                    )}
                  >
                    {coche && (
                      <Check className="h-3 w-3 text-white" strokeWidth={3} />
                    )}
                  </span>
                  <span className="flex-1 truncate font-medium">{l.name}</span>
                  <span
                    className={cn(
                      'text-xs whitespace-nowrap',
                      autre ? 'text-a-saisir-texte' : 'text-[#94a3b8]',
                    )}
                  >
                    {coche
                      ? nomType
                      : autre
                        ? `${autre} → modifier`
                        : 'sans type'}
                  </span>
                </button>
              )
            })}
          </div>
        </PopoverContent>
      </PopoverRoot>
    </div>
  )
}

function ChoixCouleur({
  nom,
  ton,
  onTon,
}: {
  nom: string
  ton: TonEtiquette
  onTon: (ton: TonEtiquette) => void
}) {
  return (
    <PopoverRoot>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Couleur de ${nom}`}
          className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            aria-hidden="true"
            className={cn('h-3.5 w-3.5 rounded-[4px] border', TONS[ton])}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-2">
        <div className="flex gap-1.5">
          {TONS_CHOIX.map((c) => (
            <button
              key={c.ton}
              type="button"
              aria-label={c.nom}
              aria-pressed={c.ton === ton}
              title={c.nom}
              onClick={() => onTon(c.ton)}
              className={cn(
                'flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border',
                TONS[c.ton],
                c.ton === ton && 'ring-2 ring-primary ring-offset-1',
              )}
            >
              {c.ton === ton && (
                <Check aria-hidden="true" className="h-3.5 w-3.5" />
              )}
            </button>
          ))}
        </div>
      </PopoverContent>
    </PopoverRoot>
  )
}

function Chiffre({
  libelle,
  valeur,
  alerte = false,
}: {
  libelle: string
  valeur: number
  alerte?: boolean
}) {
  return (
    <div
      className={cn(
        'rounded-[10px] border px-3 py-2',
        alerte
          ? 'border-amber-200 bg-a-saisir-fond text-a-saisir-texte'
          : 'border-border',
      )}
    >
      <div className={cn('text-xs', !alerte && 'text-text-light')}>
        {libelle}
      </div>
      <div className="text-lg font-bold tabular-nums">{valeur}</div>
    </div>
  )
}

function Renommage({ ligne, nombre }: { ligne: Ligne; nombre: number }) {
  const nom = ligne.name.trim()
  if (!ligne.from || !nom || nom === ligne.from || nombre === 0) {
    return null
  }
  return (
    <p className="m-0 pb-1 pl-[54px] text-xs text-text-light">
      Renommé : « {ligne.from} » → « {nom} » pour {pluriel(nombre, 'salle')}
    </p>
  )
}

function LigneRetiree({
  nom,
  salles,
  onGarder,
}: {
  nom: string
  salles: string[]
  onGarder: () => void
}) {
  return (
    <div className="flex flex-col gap-1 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2.5">
      <div className="flex items-center gap-2.5">
        <span className="flex-1 text-sm text-red-800 line-through">{nom}</span>
        <Button
          type="button"
          variant="none"
          className="h-7 px-1.5 text-[13px]"
          onClick={onGarder}
        >
          <Undo2 className="h-3.5 w-3.5" />
          Garder
        </Button>
      </div>
      <p className="m-0 text-[12.5px] leading-snug text-red-800">
        {salles.length === 0
          ? 'Aucune salle ne porte ce type.'
          : `${salles.length === 1 ? '1 salle n’aura' : `${salles.length} salles n’auront`} plus de type : ${salles.join(', ')}.`}
      </p>
    </div>
  )
}

export default LocationKindsSheet
