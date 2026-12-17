import { Button } from '@etepea/ui/button'
import { ColorPicker } from '@etepea/ui/colorPicker'
import { Input, TextArea } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import { Surtitre } from '@etepea/ui/surtitre'
import { Switch } from '@etepea/ui/switch'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { Bold, Italic, Link2 } from 'lucide-react'
import { type RefObject, useRef, useState } from 'react'

import type { ServiceInfo } from '@/api/serviceInfo.api.ts'
import {
  CarteInfos,
  TITRE_INFOS_PAR_DEFAUT,
} from '@/components/custom/infosDuService.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { can } from '@/hooks/useCan.ts'
import { useServiceName } from '@/hooks/useServiceName.ts'
import {
  INFO_MAX_CARACTERES,
  TITRE_MAX_CARACTERES,
  texteVisible,
} from '@/libs/texteEnrichi.tsx'
import {
  useServiceInfoQuery,
  useUpdateServiceInfoMutation,
} from '@/queries/useServiceInfo.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'

// Encart « Infos du service » du panneau (maquette 26b) : la même permission que l'équipe.
export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/_settings/infos-du-service',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'service-members:manage')) {
      throw redirect({
        to: '/e/$establishmentId/s/$serviceId/agenda',
        params,
      })
    }
  },
  component: InfosDuServicePage,
})

function InfosDuServicePage() {
  const { info } = useServiceInfoQuery()
  return (
    <DashboardLayout>
      {/* Monté une fois les infos lues : le formulaire part de ce qui est enregistré. */}
      {info && <Formulaire initial={info} />}
    </DashboardLayout>
  )
}

const OUTIL =
  'cursor-pointer w-8 h-8 rounded-md flex items-center justify-center text-text-dark hover:bg-muted'

type Champ = HTMLInputElement | HTMLTextAreaElement

// Gras, italique, lien, couleur : la même barre pour le titre et le texte.
function BarreDOutils({
  champ,
  valeur,
  onChange,
  nom,
}: {
  champ: RefObject<Champ | null>
  valeur: string
  onChange: (valeur: string) => void
  nom: string
}) {
  const [couleur, setCouleur] = useState('#dc2626')

  // Entoure la sélection du balisage ; pour un lien, sélectionne l'adresse à remplacer.
  const baliser = (avant: string, apres: string, aSelectionner?: string) => {
    const element = champ.current
    if (!element) {
      return
    }
    const debut = element.selectionStart ?? valeur.length
    const fin = element.selectionEnd ?? valeur.length
    const selection = valeur.slice(debut, fin) || 'texte'
    onChange(
      valeur.slice(0, debut) + avant + selection + apres + valeur.slice(fin),
    )
    requestAnimationFrame(() => {
      element.focus()
      const depart = aSelectionner
        ? debut + avant.length + selection.length + apres.indexOf(aSelectionner)
        : debut + avant.length
      element.setSelectionRange(
        depart,
        depart + (aSelectionner?.length ?? selection.length),
      )
    })
  }

  return (
    <div className="flex gap-1 px-2 py-1 rounded-t-lg bg-surface-douce border-b border-border">
      <button
        type="button"
        className={OUTIL}
        aria-label={`Gras (${nom})`}
        onClick={() => baliser('**', '**')}
      >
        <Bold className="w-4 h-4" />
      </button>
      <button
        type="button"
        className={OUTIL}
        aria-label={`Italique (${nom})`}
        onClick={() => baliser('*', '*')}
      >
        <Italic className="w-4 h-4" />
      </button>
      <button
        type="button"
        className={OUTIL}
        aria-label={`Lien (${nom})`}
        onClick={() => baliser('[', '](https://)', 'https://')}
      >
        <Link2 className="w-4 h-4" />
      </button>
      <span className="w-px my-1.5 mx-1 bg-border" />
      <div className="flex items-center px-1">
        <ColorPicker
          swatchOnly
          value={couleur}
          aria-label={`Couleur (${nom})`}
          onChange={(c) => {
            setCouleur(c)
            baliser(`{${c}:`, '}')
          }}
        />
      </div>
    </div>
  )
}

function Formulaire({ initial }: { initial: ServiceInfo }) {
  const params = Route.useParams()
  const nomDuService = useServiceName(params.establishmentId, params.serviceId)
  const enregistrer = useUpdateServiceInfoMutation()
  const [actif, setActif] = useState(initial.infoEnabled)
  const [titre, setTitre] = useState(
    initial.infoTitle ?? TITRE_INFOS_PAR_DEFAUT,
  )
  const [texte, setTexte] = useState(initial.infoText ?? '')
  const champTitre = useRef<HTMLInputElement>(null)
  const zone = useRef<HTMLTextAreaElement>(null)
  const longueur = texteVisible(texte).length
  const tropLong = longueur > INFO_MAX_CARACTERES
  const titreTropLong = texteVisible(titre).length > TITRE_MAX_CARACTERES

  return (
    <div className="max-w-[1100px] flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Infos du service</h1>
        <p className="text-sm text-text-light">
          Un petit texte libre affiché à toute l'équipe de {nomDuService} :
          consignes, horaires, contact en cas de problème.
        </p>
      </div>
      <div className="flex flex-col lg:flex-row gap-8">
        <form
          className="flex-1 flex flex-col gap-4 max-w-[640px]"
          onSubmit={(event) => {
            event.preventDefault()
            enregistrer.mutate({
              infoEnabled: actif,
              infoTitle: titre.trim() || null,
              infoText: texte.trim() || null,
            })
          }}
        >
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="infos-actif">Afficher l'encart à l'équipe</Label>
            <Switch
              id="infos-actif"
              checked={actif}
              onCheckedChange={setActif}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="infos-titre">Titre</Label>
            <div className="rounded-lg border border-border">
              <BarreDOutils
                champ={champTitre}
                valeur={titre}
                onChange={setTitre}
                nom="titre"
              />
              <Input
                id="infos-titre"
                ref={champTitre}
                value={titre}
                onChange={(e) => setTitre(e.target.value)}
                aria-invalid={titreTropLong}
                className="border-0 rounded-none rounded-b-lg focus-visible:ring-0"
              />
            </div>
            {titreTropLong && (
              <p className="text-xs text-destructive">
                {TITRE_MAX_CARACTERES} caractères au plus
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="infos-texte">Texte</Label>
            <div className="rounded-lg border border-border">
              <BarreDOutils
                champ={zone}
                valeur={texte}
                onChange={setTexte}
                nom="texte"
              />
              <TextArea
                id="infos-texte"
                ref={zone}
                rows={5}
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                aria-invalid={tropLong}
                aria-describedby="infos-aide"
                className="border-0 rounded-none rounded-b-lg focus-visible:ring-0"
              />
            </div>
            <p
              id="infos-aide"
              className={`text-xs ${tropLong ? 'text-destructive' : 'text-text-light'}`}
            >
              {longueur} / {INFO_MAX_CARACTERES} caractères
            </p>
          </div>
          <Button
            type="submit"
            className="self-start"
            disabled={tropLong || titreTropLong || enregistrer.isPending}
          >
            Enregistrer
          </Button>
        </form>
        <div className="lg:w-[340px] flex flex-col gap-2">
          <Surtitre>Aperçu</Surtitre>
          <div className="rounded-xl border border-border bg-surface-douce p-4">
            {texte.trim() ? (
              <CarteInfos titre={titre} texte={texte} />
            ) : (
              <p className="text-xs text-text-light">
                Rien ne s'affiche tant que le texte est vide.
              </p>
            )}
          </div>
          {!actif && (
            <p className="text-xs text-text-light">
              L'encart est désactivé : l'équipe ne le voit pas.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
