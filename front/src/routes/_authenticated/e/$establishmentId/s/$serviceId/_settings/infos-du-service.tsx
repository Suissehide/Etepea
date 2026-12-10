import { createFileRoute, redirect } from '@tanstack/react-router'
import { Bold, Italic, Link2 } from 'lucide-react'
import { useRef, useState } from 'react'

import type { ServiceInfo } from '@/api/serviceInfo.api.ts'
import {
  CarteInfos,
  TITRE_INFOS_PAR_DEFAUT,
} from '@/components/custom/infosDuService.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input, TextArea } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Switch } from '@/components/ui/switch.tsx'
import { can } from '@/hooks/useCan.ts'
import { useServiceName } from '@/hooks/useServiceName.ts'
import {
  COULEURS,
  type Couleur,
  INFO_MAX_CARACTERES,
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

function Formulaire({ initial }: { initial: ServiceInfo }) {
  const params = Route.useParams()
  const nomDuService = useServiceName(params.establishmentId, params.serviceId)
  const enregistrer = useUpdateServiceInfoMutation()
  const [actif, setActif] = useState(initial.infoEnabled)
  const [titre, setTitre] = useState(
    initial.infoTitle ?? TITRE_INFOS_PAR_DEFAUT,
  )
  const [texte, setTexte] = useState(initial.infoText ?? '')
  const zone = useRef<HTMLTextAreaElement>(null)
  const longueur = texteVisible(texte).length
  const tropLong = longueur > INFO_MAX_CARACTERES

  // Entoure la sélection du balisage ; pour un lien, sélectionne l'adresse à remplacer.
  const baliser = (avant: string, apres: string, aSelectionner?: string) => {
    const champ = zone.current
    if (!champ) {
      return
    }
    const { selectionStart: debut, selectionEnd: fin } = champ
    const selection = texte.slice(debut, fin) || 'texte'
    setTexte(
      texte.slice(0, debut) + avant + selection + apres + texte.slice(fin),
    )
    requestAnimationFrame(() => {
      champ.focus()
      const depart = aSelectionner
        ? debut + avant.length + selection.length + apres.indexOf(aSelectionner)
        : debut + avant.length
      champ.setSelectionRange(
        depart,
        depart + (aSelectionner?.length ?? selection.length),
      )
    })
  }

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
            <Input
              id="infos-titre"
              value={titre}
              maxLength={80}
              onChange={(e) => setTitre(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="infos-texte">Texte</Label>
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="flex gap-1 px-2 py-1 bg-surface-douce border-b border-border">
                <button
                  type="button"
                  className={OUTIL}
                  aria-label="Gras"
                  onClick={() => baliser('**', '**')}
                >
                  <Bold className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className={OUTIL}
                  aria-label="Italique"
                  onClick={() => baliser('*', '*')}
                >
                  <Italic className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className={OUTIL}
                  aria-label="Lien"
                  onClick={() => baliser('[', '](https://)', 'https://')}
                >
                  <Link2 className="w-4 h-4" />
                </button>
                <span className="w-px my-1.5 mx-1 bg-border" />
                {(Object.keys(COULEURS) as Couleur[]).map((couleur) => (
                  <button
                    key={couleur}
                    type="button"
                    className={OUTIL}
                    aria-label={`Texte en ${couleur}`}
                    title={`Texte en ${couleur}`}
                    onClick={() => baliser(`{${couleur}:`, '}')}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-full bg-current ${COULEURS[couleur]}`}
                    />
                  </button>
                ))}
              </div>
              <TextArea
                id="infos-texte"
                ref={zone}
                rows={5}
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                aria-invalid={tropLong}
                aria-describedby="infos-aide"
                className="border-0 rounded-none focus-visible:ring-0"
              />
            </div>
            <p
              id="infos-aide"
              className={`text-xs ${tropLong ? 'text-destructive' : 'text-text-light'}`}
            >
              **gras**, *italique*, [lien](adresse), {'{rouge:texte}'}.{' '}
              {longueur} / {INFO_MAX_CARACTERES} caractères, pour rester un
              petit encart.
            </p>
          </div>
          <Button
            type="submit"
            className="self-start"
            disabled={tropLong || enregistrer.isPending}
          >
            Enregistrer
          </Button>
        </form>
        <div className="lg:w-[340px] flex flex-col gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#94a3b8]">
            Aperçu
          </p>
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
