import dayjs from 'dayjs'
import { Copy, FileText, X } from 'lucide-react'
import { type FormEvent, useRef, useState } from 'react'

import type { PortalStatus } from '@/api/patientPortal.api.ts'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Surtitre } from '@/components/ui/surtitre.tsx'
import { useCan } from '@/hooks/useCan.ts'
import {
  usePatientPortalMutations,
  usePatientPortalQuery,
} from '@/queries/usePatientPortal.ts'

const MAX_BYTES = 8 * 1024 * 1024

const ACTIONS: Record<string, string> = {
  connexion: 'Connexion',
  deconnexion: 'Déconnexion',
  'conditions.acceptees': 'Conditions acceptées',
  renoncement: "Renoncement à l'espace",
  'agenda.consulte': 'Agenda consulté',
  'parcours.consulte': 'Parcours consulté',
  'absence.annoncee': 'Absence signalée',
  'document.ouvert': 'Document ouvert',
}

const le = (iso: string) => dayjs(iso).format('DD/MM/YYYY à HH:mm')

export const toBase64 = async (file: Blob) => {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

const Bloc = ({
  titre,
  children,
}: {
  titre: string
  children: React.ReactNode
}) => (
  <section className="flex flex-col gap-3 rounded-xl border border-border bg-background p-5">
    <Surtitre>{titre}</Surtitre>
    {children}
  </section>
)

function Partage({ patientID }: { patientID: string }) {
  const { share } = usePatientPortalMutations(patientID)
  const [titre, setTitre] = useState('')
  const [fichier, setFichier] = useState<File | null>(null)
  const champ = useRef<HTMLInputElement>(null)
  const tropGros = (fichier?.size ?? 0) > MAX_BYTES

  const envoyer = async (event: FormEvent) => {
    event.preventDefault()
    if (!fichier) {
      return
    }
    await share.mutateAsync({
      title: titre.trim(),
      fileName: fichier.name,
      mimeType: 'application/pdf',
      base64: await toBase64(fichier),
    })
    setTitre('')
    setFichier(null)
    if (champ.current) {
      champ.current.value = ''
    }
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={envoyer}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="portail-titre">Titre vu par le patient</Label>
        <Input
          id="portail-titre"
          maxLength={120}
          onChange={(e) => setTitre(e.target.value)}
          placeholder="Programme de vos séances"
          value={titre}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="portail-fichier">Fichier PDF (8 Mo au plus)</Label>
        <input
          accept="application/pdf"
          className="text-sm"
          id="portail-fichier"
          onChange={(e) => setFichier(e.target.files?.[0] ?? null)}
          ref={champ}
          type="file"
        />
        {tropGros && (
          <p className="text-destructive text-xs">Ce fichier dépasse 8 Mo.</p>
        )}
      </div>
      <Button
        className="self-start"
        disabled={!(fichier && titre.trim()) || tropGros}
        isLoading={share.isPending}
        type="submit"
      >
        Partager
      </Button>
    </form>
  )
}

const statutDe = (account: PortalStatus['account']) => {
  if (!account) {
    return "Ce patient n'a pas encore d'espace."
  }
  if (account.revokedAt) {
    return `Accès coupé le ${le(account.revokedAt)}.`
  }
  if (account.termsAcceptedAt) {
    return 'Espace actif.'
  }
  return account.invitationPending
    ? "Invitation envoyée, en attente d'une première connexion."
    : "Invitation expirée, le patient ne s'est jamais connecté."
}

function Acces({
  patientID,
  status,
  peutGerer,
}: {
  patientID: string
  status: PortalStatus
  peutGerer: boolean
}) {
  const { invite, revoke } = usePatientPortalMutations(patientID)
  const [email, setEmail] = useState<string | null>(null)
  const [lien, setLien] = useState<string | null>(null)
  const { account } = status
  const adresse = email ?? account?.email ?? status.patientEmail ?? ''

  return (
    <Bloc titre="Accès">
      <p className="font-medium text-foreground">{statutDe(account)}</p>
      {account?.lastLoginAt && (
        <p className="text-sm text-text-light">
          Dernière connexion le {le(account.lastLoginAt)}
        </p>
      )}
      {peutGerer && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            invite.mutate(adresse.trim() || undefined, {
              onSuccess: ({ link }) => setLien(link),
            })
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="portail-email">Adresse e-mail du patient</Label>
            <Input
              id="portail-email"
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              value={adresse}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={!adresse.trim()}
              isLoading={invite.isPending}
              type="submit"
            >
              {account ? "Renvoyer l'invitation" : 'Inviter le patient'}
            </Button>
            {account && !account.revokedAt && (
              <Button
                isLoading={revoke.isPending}
                onClick={() => revoke.mutate()}
                type="button"
                variant="outline"
              >
                Couper l'accès
              </Button>
            )}
          </div>
        </form>
      )}
      {lien && (
        <div className="flex flex-col gap-1.5 rounded-lg bg-card p-3 text-sm">
          <p>
            Lien envoyé par e-mail, valable 30 jours. Vous pouvez aussi le
            transmettre en main propre.
          </p>
          <Button
            className="self-start"
            onClick={() => navigator.clipboard.writeText(lien)}
            type="button"
            variant="outline"
          >
            <Copy className="h-4 w-4" />
            Copier le lien
          </Button>
        </div>
      )}
    </Bloc>
  )
}

export default function EspacePatient({ patientID }: { patientID: string }) {
  const { data, isPending, error } = usePatientPortalQuery(patientID)
  const { remove } = usePatientPortalMutations(patientID)
  const peutGerer = useCan('patient-portal:manage')

  if (isPending) {
    return <p className="text-sm text-text-light">Chargement…</p>
  }
  if (error || !data) {
    return <p className="text-destructive text-sm">{error?.message}</p>
  }

  const { account } = data
  const actif = account && !account.revokedAt

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Acces patientID={patientID} peutGerer={peutGerer} status={data} />

      <Bloc titre="Documents partagés">
        {data.documents.length === 0 && (
          <p className="text-sm text-text-light">Aucun document partagé.</p>
        )}
        <ul className="flex flex-col gap-2">
          {data.documents.map((d) => (
            <li
              className="flex items-center gap-3 rounded-lg border border-border p-3"
              key={d.id}
            >
              <FileText className="h-5 w-5 shrink-0 text-primary" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{d.title}</span>
                <span className="text-xs text-text-light">
                  Partagé le {le(d.sharedAt)}
                  {d.readAt ? `, lu le ${le(d.readAt)}` : ', pas encore lu'}
                </span>
              </div>
              {peutGerer && (
                <Button
                  aria-label={`Retirer ${d.title}`}
                  onClick={() => remove.mutate(d.id)}
                  size="icon"
                  type="button"
                  variant="outline"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
        {peutGerer && actif && <Partage patientID={patientID} />}
      </Bloc>

      {account && (
        <Bloc titre="Activité du patient dans son espace">
          {data.logs.length === 0 && (
            <p className="text-sm text-text-light">Aucune activité.</p>
          )}
          <ul className="flex flex-col gap-1 text-sm">
            {data.logs.map((l) => (
              <li className="flex justify-between gap-4" key={l.id}>
                <span>{ACTIONS[l.action] ?? l.action}</span>
                <span className="text-text-light">{le(l.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Bloc>
      )}
    </div>
  )
}
