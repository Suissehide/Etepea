// Réglages › Espace patient (maquette 44b) : l'application des patients du service, en un écran.
import { Button } from '@etepea/ui/button'
import {
  COULEURS_ESPACE_PATIENT,
  type CouleurEspacePatient,
  contraste,
  couleurEspacePatient,
} from '@etepea/ui/couleursEspacePatient'
import { Etiquette } from '@etepea/ui/etiquette'
import { Input } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import { Pastille } from '@etepea/ui/pastille'
import { PopoverContent, PopoverRoot, PopoverTrigger } from '@etepea/ui/popover'
import { Surtitre } from '@etepea/ui/surtitre'
import { ToggleGroup, ToggleGroupItem } from '@etepea/ui/toggleGroup'
import {
  Check,
  History,
  ImageUp,
  Monitor,
  Palette,
  Phone,
  Plus,
  Smartphone,
  Users,
  UserX,
} from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'

import type {
  PortalSettings,
  PortalSettingsInput,
} from '@/api/patientPortal.api.ts'
import { useCan } from '@/hooks/useCan.ts'
import { useUpdatePatientPortalSettingsMutation } from '@/queries/usePatientPortal.ts'
import {
  usePdfAssetMutations,
  usePdfAssetQueries,
  useSourcesImages,
} from '@/queries/usePdfAsset.ts'
import { useRolesQuery } from '@/queries/useRoles.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import { accessibleCouples } from '@/utils/tenantContext.ts'
import { ApercuEspacePatient } from './apercuEspacePatient.tsx'
import { EtatEnregistrement, type EtatSauvegarde } from './editeur.tsx'

export const SESSION = 'SESSION'
const DELAI_MAX = 168
const PAUSE_SAISIE = 700

type Saisie = Omit<PortalSettingsInput, 'absenceDelayHours'> & {
  // Texte tel que saisi : « 2 4 » ou vide restent à l'écran, signalés, sans partir au serveur.
  delai: string
}

const delaiValide = (delai: string) =>
  /^\d+$/.test(delai) && Number(delai) <= DELAI_MAX

// Enregistrement automatique : les choix partent aussitôt, la frappe après une courte pause.
function useEnregistrementAuto(initial: PortalSettings) {
  const mutation = useUpdatePatientPortalSettingsMutation()
  const [saisie, setSaisie] = useState<Saisie>({
    phone: initial.phone,
    hours: initial.hours,
    delai: String(initial.absenceDelayHours),
    color: initial.color,
    logoId: initial.logoId,
    absenceNotify: initial.absenceNotify,
  })
  const [etat, setEtat] = useState<EtatSauvegarde>('enregistre')
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined)
  const enAttente = useRef<Saisie | null>(null)
  const envoyerRef = useRef<(s: Saisie) => void>(() => undefined)
  envoyerRef.current = (s: Saisie) => {
    enAttente.current = null
    setEtat('en-cours')
    mutation.mutate(
      {
        phone: s.phone?.trim() || null,
        hours: s.hours?.trim() || null,
        absenceDelayHours: Number(s.delai),
        color: s.color,
        logoId: s.logoId,
        absenceNotify: s.absenceNotify,
      },
      {
        onSuccess: () => setEtat(enAttente.current ? 'en-cours' : 'enregistre'),
        onError: () => setEtat('a-corriger'),
      },
    )
  }

  // En quittant la page, une frappe pas encore partie part quand même.
  useEffect(
    () => () => {
      clearTimeout(minuteur.current)
      if (enAttente.current) {
        envoyerRef.current(enAttente.current)
      }
    },
    [],
  )

  const modifier = (patch: Partial<Saisie>, immediat = false) => {
    const suivante = { ...saisie, ...patch }
    setSaisie(suivante)
    clearTimeout(minuteur.current)
    if (!delaiValide(suivante.delai)) {
      enAttente.current = null
      setEtat('a-corriger')
      return
    }
    enAttente.current = suivante
    setEtat('en-cours')
    minuteur.current = setTimeout(
      () => envoyerRef.current(suivante),
      immediat ? 0 : PAUSE_SAISIE,
    )
  }

  const message = delaiValide(saisie.delai)
    ? 'Non enregistré, réessayez'
    : `Délai entre 0 et ${DELAI_MAX} h`
  return { saisie, modifier, etat, message }
}

function useNomEtablissement() {
  const user = useAuthStore((state) => state.user)
  const context = useAuthStore((state) => state.context)
  return (
    accessibleCouples(user).find(
      (c) => c.establishment.id === context?.establishmentId,
    )?.establishment.name ?? 'Établissement'
  )
}

export function ReglagesEspacePatient({
  initial,
}: {
  initial: PortalSettings
}) {
  const { saisie, modifier, etat, message } = useEnregistrementAuto(initial)
  const etablissement = useNomEtablissement()
  const [mode, setMode] = useState<'telephone' | 'ordinateur'>('telephone')
  const { sources } = useSourcesImages(saisie.logoId ? [saisie.logoId] : [])
  const logo = saisie.logoId ? (sources[saisie.logoId] ?? null) : null

  return (
    <div className="flex max-w-[1100px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-bold text-2xl text-foreground">Espace patient</h1>
          <p className="text-sm text-text-light">
            L'application des patients de {initial.name} : son allure, comment
            joindre l'équipe, les absences.
          </p>
        </div>
        <EtatEnregistrement etat={etat} message={message} />
      </div>
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <Apparence
            couleur={saisie.color}
            etablissement={etablissement}
            logo={logo}
            logoId={saisie.logoId}
            onCouleur={(color) => modifier({ color }, true)}
            onLogo={(logoId) => modifier({ logoId }, true)}
          />
          <Encart
            Icone={Phone}
            sousTitre="Affiché en haut de chaque page du patient"
            titre="Contact"
          >
            <Ligne
              aide="Le bouton « Appeler le service »"
              id="portail-telephone"
              libelle="Téléphone du service"
              premier
            >
              <Input
                className="w-48"
                id="portail-telephone"
                maxLength={40}
                onChange={(e) => modifier({ phone: e.target.value })}
                type="tel"
                value={saisie.phone ?? ''}
              />
            </Ligne>
            <Ligne
              aide="Quand on peut joindre le service"
              id="portail-horaires"
              libelle="Horaires"
            >
              <Input
                className="w-48"
                id="portail-horaires"
                maxLength={80}
                onChange={(e) => modifier({ hours: e.target.value })}
                placeholder="lun–ven, 9 h–17 h"
                value={saisie.hours ?? ''}
              />
            </Ligne>
          </Encart>
          <Absences
            delai={saisie.delai}
            destinataires={saisie.absenceNotify}
            onDelai={(delai) => modifier({ delai })}
            onDestinataires={(absenceNotify) =>
              modifier({ absenceNotify }, true)
            }
          />
          <Encart
            Icone={Users}
            sousTitre="Pour suivre l'adoption"
            titre="Accès des patients"
          >
            <div className="flex flex-wrap gap-x-10 gap-y-3 py-3">
              <Chiffre
                libelle="patients invités ont ouvert leur espace"
                total={initial.stats.invites}
                valeur={initial.stats.ouverts}
              />
              <Chiffre
                libelle="absences annoncées ces 30 derniers jours"
                valeur={initial.stats.absences}
              />
            </div>
            <p className="flex items-center gap-1.5 pb-2 text-text-light text-xs">
              <History aria-hidden className="size-3.5" />
              Le journal de chaque patient est dans sa fiche, onglet Espace
              patient.
            </p>
          </Encart>
        </div>
        <aside
          aria-label="Aperçu"
          className="flex flex-col gap-2 lg:sticky lg:top-4 lg:w-[340px]"
        >
          <div className="flex items-center justify-between gap-2">
            <Surtitre>Aperçu</Surtitre>
            <ToggleGroup
              aria-label="Appareil de l'aperçu"
              onValueChange={(v) =>
                v && setMode(v as 'telephone' | 'ordinateur')
              }
              value={mode}
            >
              <ToggleGroupItem aria-label="Téléphone" value="telephone">
                <Smartphone aria-hidden className="size-4" />
              </ToggleGroupItem>
              <ToggleGroupItem aria-label="Ordinateur" value="ordinateur">
                <Monitor aria-hidden className="size-4" />
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          <div className="rounded-xl border border-border bg-surface-douce p-4">
            <ApercuEspacePatient
              couleur={saisie.color}
              etablissement={etablissement}
              horaires={saisie.hours?.trim() || null}
              logo={logo}
              mode={mode}
              service={initial.name}
              telephone={saisie.phone?.trim() || null}
            />
          </div>
          <p className="text-text-light text-xs">
            Michel, patient fictif. L'aperçu suit chaque modification.
          </p>
        </aside>
      </div>
    </div>
  )
}

function Encart({
  Icone,
  titre,
  sousTitre,
  children,
}: {
  Icone: typeof Phone
  titre: string
  sousTitre: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="rounded-xl border border-border bg-white"
    >
      <div className="flex items-center gap-2.5 border-border border-b px-4 py-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-surface-douce text-text-light">
          <Icone aria-hidden className="size-4" />
        </span>
        <span className="flex flex-col">
          <h2 className="font-semibold text-[15px] text-foreground" id={id}>
            {titre}
          </h2>
          <span className="text-text-light text-xs">{sousTitre}</span>
        </span>
      </div>
      <div className="px-4 pb-1">{children}</div>
    </section>
  )
}

function Ligne({
  id,
  libelle,
  aide,
  premier = false,
  children,
}: {
  id?: string
  libelle: string
  aide: string
  premier?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-3 ${premier ? '' : 'border-border border-t'}`}
    >
      <span className="flex min-w-[220px] flex-1 flex-col">
        {id ? (
          <Label className="font-semibold text-foreground text-sm" htmlFor={id}>
            {libelle}
          </Label>
        ) : (
          <span className="font-semibold text-foreground text-sm">
            {libelle}
          </span>
        )}
        <span className="text-text-light text-xs">{aide}</span>
      </span>
      {children}
    </div>
  )
}

function Apparence({
  couleur,
  logo,
  logoId,
  etablissement,
  onCouleur,
  onLogo,
}: {
  couleur: string | null
  logo: string | null
  logoId: string | null
  etablissement: string
  onCouleur: (couleur: string | null) => void
  onLogo: (logoId: string | null) => void
}) {
  const choisie = couleurEspacePatient(couleur)
  const ratio = contraste(choisie.principale, '#ffffff')
  return (
    <Encart
      Icone={Palette}
      sousTitre="Ce qui identifie le service dans l'application"
      titre="Apparence"
    >
      <Ligne
        aide="Une image du service, celle du Document patient par exemple"
        libelle="Logo"
        premier
      >
        <span className="flex items-center gap-2">
          {logo ? (
            <img
              alt="Logo actuel"
              className="size-9 rounded-lg border border-border bg-white object-contain"
              src={logo}
            />
          ) : (
            <Pastille
              className="size-9 rounded-lg text-[13px]"
              id={etablissement}
              nom={etablissement}
            />
          )}
          <ChoixDuLogo logoId={logoId} onLogo={onLogo} />
        </span>
      </Ligne>
      <Ligne aide="Boutons, liens et section active" libelle="Couleur">
        <span className="flex flex-wrap items-center gap-3">
          <fieldset aria-label="Couleur" className="flex gap-2">
            {Object.entries(COULEURS_ESPACE_PATIENT).map(([cle, c]) => {
              const active = (couleur ?? 'bleu') === cle
              return (
                <button
                  aria-label={c.nom}
                  aria-pressed={active}
                  className={`flex size-7 cursor-pointer items-center justify-center rounded-full outline-offset-2 focus-visible:ring-2 focus-visible:ring-ring ${active ? 'outline-2 outline-foreground' : ''}`}
                  key={cle}
                  onClick={() =>
                    onCouleur(
                      cle === 'bleu' ? null : (cle as CouleurEspacePatient),
                    )
                  }
                  style={{ backgroundColor: c.principale }}
                  title={c.nom}
                  type="button"
                >
                  {active && (
                    <Check aria-hidden className="size-4 text-white" />
                  )}
                </button>
              )
            })}
          </fieldset>
          <Etiquette ton={ratio >= 4.5 ? 'succes' : 'alerte'}>
            <Check aria-hidden className="size-3" />
            Lisible · contraste {ratio.toFixed(1).replace('.', ',')}:1
          </Etiquette>
        </span>
      </Ligne>
    </Encart>
  )
}

function ChoixDuLogo({
  logoId,
  onLogo,
}: {
  logoId: string | null
  onLogo: (logoId: string | null) => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const { assets } = usePdfAssetQueries()
  const { sources } = useSourcesImages(assets.map((a) => a.id))
  const { deposerImage } = usePdfAssetMutations()
  const peutDeposer = useCan('pdf-design:write')
  const fichier = useRef<HTMLInputElement>(null)
  const choisir = (id: string | null) => {
    onLogo(id)
    setOuvert(false)
  }
  return (
    <PopoverRoot onOpenChange={setOuvert} open={ouvert}>
      <PopoverTrigger asChild>
        <Button aria-label="Changer le logo" size="sm" variant="outline">
          Changer
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-72 flex-col gap-2 p-3">
        <Surtitre>Images du service</Surtitre>
        <div className="grid grid-cols-4 gap-2">
          <button
            aria-pressed={logoId === null}
            className="flex aspect-square cursor-pointer items-center justify-center rounded-lg border border-border text-[10px] text-text-light aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-primary/30"
            onClick={() => choisir(null)}
            type="button"
          >
            Initiales
          </button>
          {assets.map((a) => (
            <button
              aria-label={a.fileName}
              aria-pressed={logoId === a.id}
              className="flex aspect-square cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-1 aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-primary/30"
              key={a.id}
              onClick={() => choisir(a.id)}
              title={a.fileName}
              type="button"
            >
              {sources[a.id] && (
                <img
                  alt=""
                  className="max-h-full object-contain"
                  src={sources[a.id]}
                />
              )}
            </button>
          ))}
        </div>
        {assets.length === 0 && (
          <p className="text-text-light text-xs">
            Aucune image déposée dans ce service.
          </p>
        )}
        {peutDeposer && (
          <>
            <input
              accept="image/png,image/jpeg"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) {
                  const image = await deposerImage
                    .mutateAsync(f)
                    .catch(() => null)
                  if (image) {
                    choisir(image.id)
                  }
                }
              }}
              ref={fichier}
              type="file"
            />
            <Button
              className="self-start"
              isLoading={deposerImage.isPending}
              onClick={() => fichier.current?.click()}
              size="sm"
              variant="outline"
            >
              <ImageUp aria-hidden className="size-4" />
              Déposer une image
            </Button>
            <p className="text-text-light text-xs">
              PNG ou JPEG, 2 Mo au plus.
            </p>
          </>
        )}
      </PopoverContent>
    </PopoverRoot>
  )
}

function Absences({
  delai,
  destinataires,
  onDelai,
  onDestinataires,
}: {
  delai: string
  destinataires: string[]
  onDelai: (delai: string) => void
  onDestinataires: (destinataires: string[]) => void
}) {
  const peutLireRoles = useCan('members:read')
  const { roles } = useRolesQuery()
  const choix = [
    { id: SESSION, nom: 'Soignants de la séance' },
    ...(peutLireRoles ? roles : []).map((r) => ({ id: r.id, nom: r.name })),
  ]
  const basculer = (id: string) =>
    onDestinataires(
      destinataires.includes(id)
        ? destinataires.filter((d) => d !== id)
        : [...destinataires, id],
    )
  return (
    <Encart
      Icone={UserX}
      sousTitre="Quand un patient prévient qu'il ne viendra pas"
      titre="Absences"
    >
      <Ligne
        aide="Délai pour prévenir d'une absence dans l'application. Passé ce délai, le patient doit appeler le service."
        id="portail-delai"
        libelle="Délai"
        premier
      >
        <span className="flex items-center gap-2 text-sm text-text-dark">
          <Input
            aria-invalid={!delaiValide(delai)}
            className="w-20"
            id="portail-delai"
            inputMode="numeric"
            onChange={(e) => onDelai(e.target.value)}
            value={delai}
          />
          h avant la séance
        </span>
      </Ligne>
      <Ligne
        aide="Une ligne dans Tâches › Absences, et une notification"
        libelle="Qui est prévenu"
      >
        <fieldset
          aria-label="Qui est prévenu"
          className="flex basis-full flex-wrap gap-1.5"
        >
          {choix.map((c) => {
            const actif = destinataires.includes(c.id)
            return (
              <Etiquette
                asChild
                className={`cursor-pointer text-[13px] ${actif ? '' : 'border-dashed bg-transparent hover:text-foreground'}`}
                key={c.id}
                ton={actif ? 'primaire' : 'neutre'}
              >
                <button
                  aria-pressed={actif}
                  onClick={() => basculer(c.id)}
                  type="button"
                >
                  {actif ? (
                    <Check aria-hidden className="size-3.5" />
                  ) : (
                    <Plus aria-hidden className="size-3.5" />
                  )}
                  {c.nom}
                </button>
              </Etiquette>
            )
          })}
        </fieldset>
      </Ligne>
    </Encart>
  )
}

function Chiffre({
  valeur,
  total,
  libelle,
}: {
  valeur: number
  total?: number
  libelle: string
}) {
  return (
    <p className="flex flex-col">
      <span className="font-bold text-2xl text-foreground tabular-nums">
        {valeur}
        {total !== undefined && (
          <span className="font-medium text-sm text-text-light">
            {' '}
            / {total}
          </span>
        )}
      </span>
      <span className="text-text-light text-xs">{libelle}</span>
    </p>
  )
}
