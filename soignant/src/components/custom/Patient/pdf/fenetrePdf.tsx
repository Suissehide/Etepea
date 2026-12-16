import { Button } from '@etepea/ui/button'
import { Etiquette } from '@etepea/ui/etiquette'
import {
  Popup,
  PopupContent,
  PopupDescription,
  PopupHeader,
  PopupTitle,
} from '@etepea/ui/popup'
import { Surtitre } from '@etepea/ui/surtitre'
import { Switch } from '@etepea/ui/switch'
import { PDFViewer, pdf } from '@react-pdf/renderer'
import dayjs from 'dayjs'
import { Check, Info, type LucideIcon, Mail, Send } from 'lucide-react'
import type { JSX, ReactNode } from 'react'

import { toBase64 } from '@/libs/base64.ts'
import {
  usePatientPortalMutations,
  usePatientPortalQuery,
} from '@/queries/usePatientPortal.ts'

// La fenêtre commune des documents PDF (maquette 48a) : réglages et actions à gauche, aperçu à
// droite. Fenêtre de l'app : Échap, clic à côté ou croix la ferment. `apercuOutils` se pose à
// côté du titre de l'aperçu, `apercuContenu` remplace la visionneuse (export du planning).
export function FenetrePdf({
  titre,
  sousTitre,
  icone,
  onClose,
  reglages,
  actions,
  document,
  apercu = true,
  vide,
  largeurReglages = 360,
  largeurMax = 1240,
  apercuOutils,
  apercuContenu,
}: {
  titre: string
  sousTitre: string
  icone: LucideIcon
  onClose: () => void
  reglages: ReactNode
  actions: ReactNode
  document: JSX.Element | null
  apercu?: boolean
  vide: string
  largeurReglages?: number
  largeurMax?: number
  apercuOutils?: ReactNode
  apercuContenu?: ReactNode
}) {
  return (
    <Popup modal onOpenChange={(ouvert) => !ouvert && onClose()} open>
      <PopupContent
        className="h-[90vh] max-h-[90vh] min-w-0 overflow-hidden rounded-xl p-0"
        style={{ width: `min(${largeurMax}px, 96vw)` }}
      >
        <PopupHeader className="px-6 py-4 pr-14">
          <PopupTitle icon={icone}>
            <span className="flex flex-col">
              {titre}
              <PopupDescription className="font-normal text-sm text-text-light">
                {sousTitre}
              </PopupDescription>
            </span>
          </PopupTitle>
        </PopupHeader>
        <div className="flex min-h-0 flex-1">
          <aside
            className="flex shrink-0 flex-col border-border border-r"
            style={{ width: largeurReglages }}
          >
            <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
              <Surtitre>Contenu</Surtitre>
              {reglages}
            </div>
            <div className="flex flex-col gap-2.5 border-border border-t px-5 py-4">
              {actions}
            </div>
          </aside>
          {apercu && (
            <div className="flex min-w-0 flex-1 flex-col gap-3 bg-[#eef1f5] px-5 py-4">
              <div className="flex min-h-8 items-center justify-between gap-3">
                <Surtitre>Aperçu</Surtitre>
                {apercuOutils}
              </div>
              {apercuContenu ?? (
                <div className="min-h-0 flex-1 overflow-hidden rounded-md bg-white shadow-[0_4px_18px_rgba(4,24,43,.14)]">
                  {document ? (
                    <PDFViewer height="100%" showToolbar={false} width="100%">
                      {document}
                    </PDFViewer>
                  ) : (
                    <div className="flex h-full items-center justify-center px-6 text-center text-sm text-text-light">
                      {vide}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </PopupContent>
    </Popup>
  )
}

// Une partie du document, avec ce qu'elle ajoute. `bloquee` : faute du droit de la lire.
export function PartieDuDocument({
  id,
  libelle,
  detail,
  coche,
  bloquee = false,
  onChange,
}: {
  id: string
  libelle: string
  detail?: string
  coche: boolean
  bloquee?: boolean
  onChange: (coche: boolean) => void
}) {
  return (
    <div className="flex items-start gap-2.5 border-border border-t py-2.5 first:border-t-0 first:pt-0">
      <Switch
        aria-describedby={detail ? `${id}-detail` : undefined}
        checked={coche}
        className="mt-0.5"
        disabled={bloquee}
        id={id}
        onCheckedChange={onChange}
      />
      <span className="flex flex-col">
        <label
          className={`font-semibold text-sm ${bloquee ? 'text-text-light' : 'text-foreground'}`}
          htmlFor={id}
        >
          {libelle}
        </label>
        {detail && (
          <span className="text-text-light text-xs" id={`${id}-detail`}>
            {detail}
          </span>
        )}
      </span>
    </div>
  )
}

export function NoteDuDocument({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-surface-douce px-3 py-2.5 text-text-light text-xs">
      <Info aria-hidden className="mt-px size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  )
}

export function EnvoiMssante() {
  return (
    <p className="flex items-center gap-2 text-text-light text-xs">
      <Mail aria-hidden className="size-3.5" />
      Envoi MSSanté
      <Etiquette ton="neutre">Bientôt</Etiquette>
      après l'INS qualifiée
    </p>
  )
}

// « Remettre dans l'espace patient » (maquette 48c) : dit si le document a déjà été remis,
// et quand il a été lu. Une nouvelle version REMPLACE l'ancienne : le patient n'en garde
// qu'une, marquée Nouveau et non lue.
export function RemiseEspacePatient({
  patientId,
  titre,
  fileName,
  document,
  pret,
}: {
  patientId: string
  titre: string
  fileName: string
  document: JSX.Element | null
  pret: boolean
}) {
  const { data } = usePatientPortalQuery(patientId)
  const { share, remove } = usePatientPortalMutations(patientId)
  const actif = Boolean(data?.account && !data.account.revokedAt)
  // Les versions déjà remises, la plus récente d'abord (le back les trie ainsi).
  const anciennes = (
    Array.isArray(data?.documents) ? data.documents : []
  ).filter((d) => d.title === titre)
  const deja = anciennes[0]
  if (!actif) {
    return (
      <p className="text-text-light text-xs">
        Pas d'espace patient actif : invitez le patient depuis sa fiche pour le
        lui remettre sans papier.
      </p>
    )
  }
  return (
    <>
      {deja && (
        <div className="flex flex-col gap-0.5 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-green-800 text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-sm">
            <Check aria-hidden className="size-3.5" />
            Remis le {dayjs(deja.sharedAt).format('DD/MM à HH:mm')}
          </span>
          {deja.readAt
            ? `Lu par le patient le ${dayjs(deja.readAt).format('DD/MM à HH:mm')}`
            : 'Pas encore lu par le patient'}
        </div>
      )}
      <Button
        disabled={!(document && pret)}
        isLoading={share.isPending || remove.isPending}
        onClick={async () => {
          if (!document) {
            return
          }
          // La nouvelle version d'abord : si son envoi échoue, l'ancienne reste en place.
          // Les erreurs sont déjà annoncées par les mutations (toast).
          try {
            await share.mutateAsync({
              title: titre,
              fileName,
              mimeType: 'application/pdf',
              base64: await toBase64(await pdf(document).toBlob()),
            })
            for (const ancienne of anciennes) {
              await remove.mutateAsync(ancienne.id)
            }
          } catch {
            return
          }
        }}
        variant="outline"
      >
        <Send aria-hidden className="size-4" />
        {deja
          ? 'Remplacer par cette version'
          : "Remettre dans l'espace patient"}
      </Button>
      {deja && (
        <p className="text-text-light text-xs">
          L'ancienne version sera retirée de son espace.
        </p>
      )}
    </>
  )
}
