import { Button } from '@etepea/ui/button'
import DropdownFilter from '@etepea/ui/dropdownFilter'
import { EtatVide } from '@etepea/ui/etatVide'
import { Etiquette, type TonEtiquette } from '@etepea/ui/etiquette'
import { Input } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import {
  PopoverContent,
  PopoverMenuItem,
  PopoverRoot,
  PopoverTrigger,
} from '@etepea/ui/popover'
import {
  Popup,
  PopupBody,
  PopupContent,
  PopupFooter,
  PopupHeader,
  PopupTitle,
} from '@etepea/ui/popup'
import type { Features } from '@etepea/ui/table/features'
import { ReactTable } from '@etepea/ui/table/reactTable'
import { Link, useParams } from '@tanstack/react-router'
import { createColumnHelper } from '@tanstack/react-table'
import dayjs from 'dayjs'
import {
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  Copy,
  Eye,
  FileText,
  History,
  Info,
  Send,
  Trash2,
  Upload,
  Users,
  UserX,
} from 'lucide-react'
import { type FormEvent, type ReactNode, useId, useRef, useState } from 'react'

import {
  PatientPortalApi,
  type PortalDocument,
  type PortalStatus,
} from '@/api/patientPortal.api.ts'
import { useCan } from '@/hooks/useCan.ts'
import { toBase64 } from '@/libs/base64.ts'
import {
  usePatientPortalMutations,
  usePatientPortalQuery,
} from '@/queries/usePatientPortal.ts'
import type { Patient } from '@/types/patient.ts'
import type { RubriqueEspace } from '../dossier.ts'
import BilanPdfModal from '../pdf/bilan-pdf-modal.tsx'

const MAX_BYTES = 8 * 1024 * 1024

// Libellé et famille de chaque action, comme les journaux d'activité.
const ACTIONS: Record<
  string,
  { label: string; type: string; ton: TonEtiquette }
> = {
  connexion: { label: 'Connexion', type: 'Compte', ton: 'neutre' },
  deconnexion: { label: 'Déconnexion', type: 'Compte', ton: 'neutre' },
  'conditions.acceptees': {
    label: 'Conditions acceptées',
    type: 'Compte',
    ton: 'succes',
  },
  renoncement: {
    label: "Renoncement à l'espace",
    type: 'Compte',
    ton: 'danger',
  },
  'agenda.consulte': {
    label: 'Agenda consulté',
    type: 'Consultation',
    ton: 'neutre',
  },
  'parcours.consulte': {
    label: 'Parcours consulté',
    type: 'Consultation',
    ton: 'neutre',
  },
  'absence.annoncee': {
    label: 'Absence signalée',
    type: 'Séance',
    ton: 'alerte',
  },
  'document.ouvert': {
    label: 'Document ouvert',
    type: 'Document',
    ton: 'primaire',
  },
  'rappels.modifies': {
    label: 'Rappels modifiés',
    type: 'Compte',
    ton: 'neutre',
  },
  'rappel.notification': {
    label: 'Rappel envoyé par notification',
    type: 'Séance',
    ton: 'neutre',
  },
  'rappel.email': {
    label: 'Rappel envoyé par e-mail',
    type: 'Séance',
    ton: 'neutre',
  },
  'proche.invite': { label: 'Proche invité', type: 'Proches', ton: 'primaire' },
  'proche.modifie': {
    label: 'Accès d’un proche modifié',
    type: 'Proches',
    ton: 'neutre',
  },
  'proche.retire': {
    label: 'Accès d’un proche retiré',
    type: 'Proches',
    ton: 'danger',
  },
}

const DROITS: Record<string, string> = {
  agenda: 'agenda',
  documents: 'documents',
  absence: 'absences',
}

type Log = PortalStatus['logs'][number]

const columnHelper = createColumnHelper<Features, Log>()

const colonnes = [
  columnHelper.accessor('createdAt', {
    header: 'Date',
    cell: (info) => dayjs(info.getValue()).format('DD/MM/YYYY'),
    size: 110,
  }),
  columnHelper.accessor((row) => dayjs(row.createdAt).format('HH:mm'), {
    id: 'heure',
    header: 'Heure',
    size: 80,
  }),
  columnHelper.accessor((row) => row.by ?? 'Patient', {
    id: 'auteur',
    header: 'Par',
    size: 160,
  }),
  columnHelper.accessor((row) => ACTIONS[row.action]?.label ?? row.action, {
    id: 'action',
    header: 'Action',
    size: 220,
  }),
  columnHelper.accessor((row) => row.detail ?? '', {
    id: 'detail',
    header: 'Détail',
    size: 280,
    cell: (info) => info.getValue() || '—',
  }),
  columnHelper.accessor((row) => ACTIONS[row.action]?.type ?? 'Autre', {
    id: 'type',
    header: 'Type',
    size: 140,
    cell: ({ row: { original } }) => {
      const a = ACTIONS[original.action]
      return (
        <Etiquette ton={a?.ton ?? 'neutre'}>{a?.type ?? 'Autre'}</Etiquette>
      )
    },
  }),
]

// Toutes les actions sauf les simples consultations, qui noient le reste.
const SANS_CONSULTATIONS = Object.keys(ACTIONS).filter(
  (a) => ACTIONS[a]?.type !== 'Consultation',
)

function Journal({ logs }: { logs: Log[] }) {
  const [actions, setActions] = useState(SANS_CONSULTATIONS)
  const lignes = logs.filter((l) => actions.includes(l.action))
  const options = Object.entries(ACTIONS).map(([id, a]) => ({
    id,
    label: a.label,
    group: a.type,
    checked: actions.includes(id),
  }))

  return (
    <section className="flex flex-col gap-3">
      <ReactTable<Log>
        columns={colonnes}
        data={lignes}
        emptyState={<EtatVide>Aucune activité trouvée</EtatVide>}
        filterId="journal-espace-patient"
        pagination
        customHeader={() => (
          <div className="mb-3 flex items-center gap-3">
            <DropdownFilter
              actif={actions.length !== Object.keys(ACTIONS).length}
              compteur={actions.length}
              filters={options}
              onFilterChange={(id, coche) =>
                setActions((prev) =>
                  coche ? [...prev, id] : prev.filter((a) => a !== id),
                )
              }
              titreCompteur={`${actions.length} action(s) cochée(s)`}
              triggerLabel="Actions"
            />
          </div>
        )}
      />
    </section>
  )
}

const le = (iso: string) => dayjs(iso).format('DD/MM/YYYY à HH:mm')

const date = (iso: string) => dayjs(iso).format('DD/MM/YYYY')

// État de l'accès, en une phrase.
const statutDe = (account: PortalStatus['account']) => {
  if (!account) {
    return "Pas encore d'espace patient"
  }
  if (account.revokedAt) {
    return `Accès coupé le ${le(account.revokedAt)}`
  }
  if (account.termsAcceptedAt) {
    return 'Espace actif'
  }
  return account.invitationPending
    ? 'Invitation envoyée, en attente de première connexion'
    : 'Invitation expirée, jamais connecté'
}

const tonDe = (account: PortalStatus['account']) => {
  if (account?.termsAcceptedAt && !account.revokedAt) {
    return 'bg-green-50 text-green-700'
  }
  if (account?.revokedAt) {
    return 'bg-red-50 text-red-700'
  }
  return 'bg-muted text-text-light'
}

// Bandeau d'accès (maquette 45b) : l'état en une ligne, les actions à droite.
function BandeauAcces({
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
  const details = [
    account?.email,
    account?.lastLoginAt && `dernière connexion le ${le(account.lastLoginAt)}`,
    account?.termsAcceptedAt &&
      `conditions acceptées le ${date(account.termsAcceptedAt)}`,
  ].filter(Boolean)
  const inviter = () =>
    invite.mutate(adresse.trim() || undefined, {
      onSuccess: ({ link }) => setLien(link),
    })

  return (
    <section
      aria-label="Accès à l'espace patient"
      className="flex flex-col gap-3 rounded-xl border border-border bg-white px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${tonDe(account)}`}
        >
          {account && !account.revokedAt ? (
            <Check aria-hidden className="size-4" />
          ) : (
            <UserX aria-hidden className="size-4" />
          )}
        </span>
        <span className="flex min-w-48 flex-1 flex-col">
          <span className="font-semibold text-foreground text-sm">
            {statutDe(account)}
          </span>
          {details.length > 0 && (
            <span className="text-text-light text-xs">
              {details.join(' · ')}
            </span>
          )}
        </span>
        {peutGerer && account && (
          <div className="flex flex-wrap gap-2">
            <Button
              isLoading={invite.isPending}
              onClick={inviter}
              size="sm"
              variant="outline"
            >
              Renvoyer l'invitation
            </Button>
            {!account.revokedAt && (
              <Button
                className="text-destructive"
                isLoading={revoke.isPending}
                onClick={() => revoke.mutate()}
                size="sm"
                variant="outline"
              >
                Couper l'accès
              </Button>
            )}
          </div>
        )}
      </div>
      {peutGerer && !account && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            inviter()
          }}
        >
          <div className="flex min-w-64 flex-1 flex-col gap-1.5">
            <Label htmlFor="portail-email">Adresse e-mail du patient</Label>
            <Input
              id="portail-email"
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              value={adresse}
            />
          </div>
          <Button
            disabled={!adresse.trim()}
            isLoading={invite.isPending}
            type="submit"
          >
            Inviter le patient
          </Button>
        </form>
      )}
      {lien && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-card p-3 text-sm">
          <p className="flex-1">
            Lien envoyé par e-mail, valable 30 jours. Vous pouvez aussi le
            transmettre en main propre.
          </p>
          <Button
            onClick={() => navigator.clipboard.writeText(lien)}
            size="sm"
            type="button"
            variant="outline"
          >
            <Copy className="h-4 w-4" />
            Copier le lien
          </Button>
        </div>
      )}
    </section>
  )
}

const titreDuFichier = (nom: string) =>
  nom
    .replace(/\.pdf$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim()

// « Déposer un PDF… » (maquette 45d) : le formulaire n'est plus affiché en permanence.
function DeposerUnPdf({
  patientID,
  prenom,
  open,
  onOpenChange,
}: {
  patientID: string
  prenom: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { share } = usePatientPortalMutations(patientID)
  const [titre, setTitre] = useState('')
  const [fichier, setFichier] = useState<File | null>(null)
  const champ = useRef<HTMLInputElement>(null)
  const tropGros = (fichier?.size ?? 0) > MAX_BYTES
  const fermer = (o: boolean) => {
    if (!o) {
      setTitre('')
      setFichier(null)
    }
    onOpenChange(o)
  }
  const choisir = (f: File | undefined) => {
    if (!f) {
      return
    }
    setFichier(f)
    if (!titre.trim()) {
      setTitre(titreDuFichier(f.name))
    }
  }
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
    fermer(false)
  }

  return (
    <Popup modal onOpenChange={fermer} open={open}>
      <PopupContent>
        <form className="flex min-h-0 flex-col" onSubmit={envoyer}>
          <PopupHeader>
            <PopupTitle>Déposer un PDF</PopupTitle>
          </PopupHeader>
          <PopupBody className="flex flex-col gap-4">
            <input
              accept="application/pdf"
              aria-label="Fichier PDF"
              className="hidden"
              onChange={(e) => choisir(e.target.files?.[0])}
              ref={champ}
              type="file"
            />
            <button
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-border-dark border-dashed bg-surface-douce p-4 text-left"
              onClick={() => champ.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                choisir(e.dataTransfer.files[0])
              }}
              type="button"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FileText aria-hidden className="size-5" />
              </span>
              <span className="flex flex-1 flex-col">
                <span className="font-semibold text-sm">
                  {fichier ? fichier.name : 'Choisir ou glisser un PDF'}
                </span>
                <span className="text-text-light text-xs">
                  {fichier
                    ? `${Math.round(fichier.size / 1024)} Ko · PDF`
                    : '8 Mo au plus'}
                </span>
              </span>
            </button>
            {tropGros && (
              <p className="text-destructive text-xs">
                Ce fichier dépasse 8 Mo.
              </p>
            )}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="portail-titre">Titre vu par le patient</Label>
              <Input
                id="portail-titre"
                maxLength={120}
                onChange={(e) => setTitre(e.target.value)}
                value={titre}
              />
            </div>
            <p className="flex items-start gap-1.5 text-text-light text-xs">
              <Info aria-hidden className="mt-px size-3.5 shrink-0" />
              {prenom} le verra dans « Documents » de son espace, marqué
              Nouveau.
            </p>
          </PopupBody>
          <PopupFooter>
            <Button
              onClick={() => fermer(false)}
              type="button"
              variant="outline"
            >
              Annuler
            </Button>
            <Button
              disabled={!(fichier && titre.trim()) || tropGros}
              isLoading={share.isPending}
              type="submit"
            >
              <Send aria-hidden className="size-4" />
              Partager
            </Button>
          </PopupFooter>
        </form>
      </PopupContent>
    </Popup>
  )
}

// Ouvre le PDF remis dans un nouvel onglet, sans le compter comme lu par le patient.
const ouvrirLeDocument = async (patientID: string, documentId: string) => {
  const fenetre = window.open('', '_blank')
  try {
    const blob = await PatientPortalApi.documentFile(patientID, documentId)
    const url = URL.createObjectURL(blob)
    if (fenetre) {
      fenetre.location.href = url
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch {
    fenetre?.close()
  }
}

function LigneDocument({
  document: d,
  patientID,
  peutGerer,
  onRetirer,
}: {
  document: PortalDocument
  patientID: string
  peutGerer: boolean
  onRetirer: () => void
}) {
  return (
    <tr className="border-border border-t">
      <td className="px-4 py-2.5">
        <span className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <FileText aria-hidden className="size-4" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold">{d.title}</span>
            <span className="truncate text-text-light text-xs">
              {d.fileName}
            </span>
          </span>
        </span>
      </td>
      <td className="px-4 py-2.5">
        {date(d.sharedAt)}
        {d.sharedByName && (
          <span className="block text-text-light text-xs">
            par {d.sharedByName}
          </span>
        )}
      </td>
      <td className="px-4 py-2.5">
        {d.readAt ? (
          <Etiquette ton="succes">
            <Check aria-hidden className="size-3" />
            Lu le {dayjs(d.readAt).format('DD/MM à HH:mm')}
          </Etiquette>
        ) : (
          <Etiquette ton="neutre">
            <Clock aria-hidden className="size-3" />
            Pas encore lu
          </Etiquette>
        )}
      </td>
      <td className="px-2 py-2.5">
        <span className="flex justify-end gap-1">
          <Button
            aria-label={`Ouvrir ${d.title}`}
            onClick={() => void ouvrirLeDocument(patientID, d.id)}
            size="icon"
            type="button"
            variant="ghost"
          >
            <Eye className="size-4" />
          </Button>
          {peutGerer && (
            <Button
              aria-label={`Retirer ${d.title}`}
              className="text-destructive"
              onClick={onRetirer}
              size="icon"
              type="button"
              variant="ghost"
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </span>
      </td>
    </tr>
  )
}

// Rubrique Documents (maquette 45b) : tableau pleine largeur, partage par un seul bouton.
function Documents({
  patient,
  status,
  peutGerer,
}: {
  patient: Patient
  status: PortalStatus
  peutGerer: boolean
}) {
  const { remove } = usePatientPortalMutations(patient.id)
  const peutBilan = useCan('pdf:export')
  const [depot, setDepot] = useState(false)
  const [bilan, setBilan] = useState(false)
  const { account, documents } = status
  const actif = Boolean(account && !account.revokedAt)
  const lus = documents.filter((d) => d.readAt).length
  const partager = peutGerer && actif && (
    <PopoverRoot>
      <PopoverTrigger asChild>
        <Button>
          <Send aria-hidden className="size-4" />
          Partager un document
          <ChevronDown aria-hidden className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-1">
        {peutBilan && (
          <PopoverMenuItem
            icon={<ClipboardList className="size-4" />}
            onClick={() => setBilan(true)}
          >
            Bilan éducatif
          </PopoverMenuItem>
        )}
        <PopoverMenuItem
          icon={<Upload className="size-4" />}
          onClick={() => setDepot(true)}
        >
          Déposer un PDF…
        </PopoverMenuItem>
      </PopoverContent>
    </PopoverRoot>
  )

  return (
    <section aria-labelledby="titre-documents" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-1 flex-col">
          <h3
            className="flex items-center gap-2 font-bold text-base text-foreground"
            id="titre-documents"
          >
            Documents partagés
            <span className="rounded-full bg-muted px-2 font-semibold text-text-light text-xs">
              {documents.length}
            </span>
          </h3>
          <p className="text-text-light text-xs">
            Ce que {patient.firstName} retrouve dans « Documents » de son
            espace.
            {documents.length > 0 &&
              ` ${lus} lu${lus > 1 ? 's' : ''} sur ${documents.length}.`}
          </p>
        </div>
        {documents.length > 0 && partager}
      </div>
      {documents.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-surface-douce text-left text-text-light text-xs">
              <tr>
                <th className="px-4 py-2 font-semibold">Document</th>
                <th className="w-44 px-4 py-2 font-semibold">Partagé</th>
                <th className="w-44 px-4 py-2 font-semibold">Lecture</th>
                <th className="w-24 px-2 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {documents.map((d) => (
                <LigneDocument
                  document={d}
                  key={d.id}
                  onRetirer={() => remove.mutate(d.id)}
                  patientID={patient.id}
                  peutGerer={peutGerer}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-white px-6 py-8 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <FileText aria-hidden className="size-5" />
          </span>
          <p className="font-semibold text-foreground">
            Aucun document partagé
          </p>
          <p className="max-w-md text-sm text-text-light">
            {actif
              ? 'Programme, consignes ou bilan : partagez-les ici plutôt que de les imprimer.'
              : `Invitez ${patient.firstName} pour lui remettre ses documents sans papier.`}
          </p>
          {partager}
        </div>
      )}
      <DeposerUnPdf
        onOpenChange={setDepot}
        open={depot}
        patientID={patient.id}
        prenom={patient.firstName}
      />
      {bilan && (
        <BilanPdfModal onClose={() => setBilan(false)} patient={patient} />
      )}
    </section>
  )
}

type ParamsFiche = {
  establishmentId: string
  serviceId: string
  patientID: string
}

// Vers une autre rubrique de l'espace, depuis la fiche.
function VersRubrique({
  rubrique,
  children,
}: {
  rubrique: RubriqueEspace
  children: ReactNode
}) {
  const params = useParams({ strict: false }) as ParamsFiche
  return (
    <Link
      className="flex items-center gap-1 font-semibold text-primary text-xs hover:underline"
      params={params}
      search={{ section: 'espace-patient', rubrique }}
      to="/e/$establishmentId/s/$serviceId/patient/$patientID"
    >
      {children}
      <ArrowRight aria-hidden className="size-3.5" />
    </Link>
  )
}

function Carte({
  titre,
  Icone,
  action,
  children,
}: {
  titre: string
  Icone: typeof FileText
  action?: ReactNode
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-xl border border-border bg-white p-4"
    >
      <div className="flex items-center gap-2">
        <Icone aria-hidden className="size-4 text-text-light" />
        <h3 className="flex-1 font-semibold text-foreground text-sm" id={id}>
          {titre}
        </h3>
        {action}
      </div>
      {children}
    </section>
  )
}

const RESUME = 'text-sm text-text-dark'
const AIDE = 'text-text-light text-xs'

function ResumeDocuments({ status }: { status: PortalStatus }) {
  const { documents } = status
  const nonLus = documents.filter((d) => !d.readAt)
  return (
    <Carte
      action={<VersRubrique rubrique="documents">Voir</VersRubrique>}
      Icone={FileText}
      titre="Documents"
    >
      <p className={RESUME}>
        <span className="font-bold text-2xl text-foreground">
          {documents.length}
        </span>{' '}
        partagé{documents.length > 1 ? 's' : ''}
        {nonLus.length > 0 &&
          ` · ${nonLus.length} pas encore lu${nonLus.length > 1 ? 's' : ''}`}
      </p>
      {nonLus[0] ? (
        <p className={AIDE}>Pas encore lu : {nonLus[0].title}</p>
      ) : (
        documents[0] && <p className={AIDE}>Dernier : {documents[0].title}</p>
      )}
    </Carte>
  )
}

function Rappels({ account }: { account: PortalStatus['account'] }) {
  const notification = account?.reminderPush
    ? account.pushDevices > 0
      ? `activée · ${account.pushDevices} appareil${account.pushDevices > 1 ? 's' : ''}`
      : 'activée, mais aucun appareil ne les a acceptées'
    : 'désactivée par le patient'
  return (
    <Carte Icone={Bell} titre="Rappels">
      {account ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-text-light">Notification</dt>
          <dd className="m-0 text-text-dark">{notification}</dd>
          <dt className="text-text-light">E-mail</dt>
          <dd className="m-0 text-text-dark">
            {account.reminderEmail ? 'activé' : 'désactivé par le patient'}
          </dd>
        </dl>
      ) : (
        <p className={AIDE}>Sans espace, pas de rappel.</p>
      )}
      <p className={AIDE}>
        La veille de chaque séance. Le patient les règle dans son espace.
      </p>
    </Carte>
  )
}

// Aidants (MDS-91) : invités et retirés par le patient lui-même.
function Aidants({ status }: { status: PortalStatus }) {
  return (
    <Carte Icone={Users} titre="Aidants">
      {status.caregivers.length === 0 ? (
        <p className={AIDE}>
          Aucun proche n'a d'accès. Le patient peut en inviter depuis son
          espace.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {status.caregivers.map((p) => (
            <li className="flex flex-col" key={p.id}>
              <span className="font-medium text-sm">
                {p.name}
                {p.relation && (
                  <span className="font-normal text-text-light">
                    {' '}
                    · {p.relation}
                  </span>
                )}
              </span>
              <span className={AIDE}>
                {p.email} · accès :{' '}
                {p.scopes.map((s) => DROITS[s] ?? s).join(', ')}
                {p.lastLoginAt
                  ? ` · dernière connexion le ${le(p.lastLoginAt)}`
                  : ' · jamais connecté'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Carte>
  )
}

function ActiviteRecente({ logs }: { logs: Log[] }) {
  const recentes = logs
    .filter((l) => SANS_CONSULTATIONS.includes(l.action))
    .slice(0, 4)
  return (
    <Carte
      action={<VersRubrique rubrique="activite">Tout voir</VersRubrique>}
      Icone={History}
      titre="Activité récente"
    >
      {recentes.length === 0 ? (
        <p className={AIDE}>Aucune action pour l'instant.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {recentes.map((l) => (
            <li className="flex items-baseline gap-2 text-sm" key={l.id}>
              <span className="w-24 shrink-0 text-text-light text-xs">
                {dayjs(l.createdAt).format('DD/MM HH:mm')}
              </span>
              <span className="flex-1 text-text-dark">
                {ACTIONS[l.action]?.label ?? l.action}
                {l.by && <span className="text-text-light"> · {l.by}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Carte>
  )
}

// Rubrique Fiche : le résumé de l'espace, avant les documents.
function Fiche({
  patient,
  status,
  peutGerer,
}: {
  patient: Patient
  status: PortalStatus
  peutGerer: boolean
}) {
  return (
    <div className="flex flex-col gap-4">
      <BandeauAcces
        patientID={patient.id}
        peutGerer={peutGerer}
        status={status}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <ResumeDocuments status={status} />
        <Rappels account={status.account} />
        <Aidants status={status} />
        {status.account && <ActiviteRecente logs={status.logs} />}
      </div>
    </div>
  )
}

// L'onglet Espace patient de la fiche : la rubrique choisie dans le panneau (Fiche par défaut).
export default function EspacePatient({
  patient,
  rubrique,
}: {
  patient: Patient
  rubrique: RubriqueEspace
}) {
  const { data, isPending, error } = usePatientPortalQuery(patient.id)
  const peutGerer = useCan('patient-portal:manage')

  if (isPending) {
    return <p className="text-sm text-text-light">Chargement…</p>
  }
  if (error || !data) {
    return <p className="text-destructive text-sm">{error?.message}</p>
  }

  const vue = rubrique === 'activite' && !data.account ? 'fiche' : rubrique

  return (
    <div className="flex flex-col gap-5">
      {vue === 'fiche' && (
        <Fiche patient={patient} peutGerer={peutGerer} status={data} />
      )}
      {vue === 'documents' && (
        <Documents patient={patient} peutGerer={peutGerer} status={data} />
      )}
      {vue === 'activite' && (
        <section className="flex flex-col gap-3">
          <h3 className="font-bold text-base text-foreground">
            Activité de l'espace
          </h3>
          <Journal logs={data.logs} />
        </section>
      )}
    </div>
  )
}
