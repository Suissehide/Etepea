import { Button } from '@etepea/ui/button'
import { CaseACocher } from '@etepea/ui/caseACocher'
import { cn } from '@etepea/ui/cn'
import { Label } from '@etepea/ui/label'
import { initiales, teinteDe } from '@etepea/ui/pastille'
import { Select } from '@etepea/ui/select'
import dayjs from 'dayjs'
import { Download, FileText, Pencil, Plus, Send, X } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'

import {
  type Choix,
  ChoixCorrespondant,
} from '@/components/custom/Correspondant/choixCorrespondant.tsx'
import { PastilleCorrespondant } from '@/components/custom/Correspondant/correspondant.tsx'
import { useCan } from '@/hooks/useCan.ts'
import { toBase64 } from '@/libs/base64.ts'
import { fusionner, valeursDeFusion } from '@/libs/courrier.ts'
import {
  educationDe,
  premiereSeance,
  seancesParThematique,
} from '@/libs/education.ts'
import { useCompetencesQuery } from '@/queries/useCompetence.ts'
import {
  useCorrespondantMutations,
  useCorrespondantsDuDossierQuery,
} from '@/queries/useCorrespondant.ts'
import {
  useCourrierMutations,
  useLetterTemplatesQuery,
  usePatientDocumentsQuery,
} from '@/queries/useCourrier.ts'
import {
  usePatientPortalMutations,
  usePatientPortalQuery,
  usePatientPortalSettingsQuery,
} from '@/queries/usePatientPortal.ts'
import { usePatientServiceFileQuery } from '@/queries/usePatientServiceFile.ts'
import { usePatientSlotsQuery } from '@/queries/useSlot.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import type {
  Correspondant,
  CorrespondantDuDossier,
} from '@/types/correspondant.ts'
import type { DestinataireCourrier, PatientDocument } from '@/types/courrier.ts'
import type { Patient } from '@/types/patient.ts'
import {
  blobDuCourrier,
  copiesDe,
  type EnteteCourrier,
  principalDe,
  telechargerCourrier,
} from '../pdf/courrier.pdf.tsx'

const nomDeFichier = (d: Pick<PatientDocument, 'title' | 'createdAt'>) =>
  `${d.title}-${dayjs(d.createdAt).format('YYYY-MM-DD')}.pdf`.replace(
    /[^\w.-]+/g,
    '-',
  )

const CIVILITE: Record<string, string> = { male: 'M.', female: 'Mme' }
const nomDuPatient = (p: Patient) =>
  [CIVILITE[p.gender ?? ''], p.firstName, p.lastName].filter(Boolean).join(' ')

const useEntete = (): EnteteCourrier => {
  const user = useAuthStore((st) => st.user)
  const context = useAuthStore((st) => st.context)
  const { data: reglages } = usePatientPortalSettingsQuery()
  return {
    etablissement:
      user?.establishments.find((e) => e.id === context?.establishmentId)
        ?.name ?? '',
    service: context?.serviceName ?? null,
    telephone: reglages?.phone ?? null,
  }
}

// Courriers (maquette 50b) : le composeur sur une page, destinataires pris dans les
// correspondants, aperçu modifiable ; dessous, les courriers déjà faits.
export default function DocumentsPatient({ patient }: { patient: Patient }) {
  const canWrite = useCan('clinical:write')
  const { documents, isPending } = usePatientDocumentsQuery(patient.id)
  const entete = useEntete()
  const [ouvert, setOuvert] = useState(false)
  // Sans courrier, le composeur s'ouvre d'emblée ; sinon on vient d'abord consulter.
  useEffect(() => {
    if (!isPending && documents.length === 0) {
      setOuvert(true)
    }
  }, [isPending, documents.length])

  return (
    <div className="flex flex-col gap-4 pb-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Courriers</h2>
        {canWrite && !ouvert && (
          <Button size="sm" onClick={() => setOuvert(true)}>
            <Plus aria-hidden className="size-4" />
            Nouveau courrier
          </Button>
        )}
      </div>
      {canWrite && ouvert && (
        <NouveauCourrier
          patient={patient}
          entete={entete}
          onFermer={() => setOuvert(false)}
        />
      )}
      <TableDesCourriers documents={documents} entete={entete} />
    </div>
  )
}

function TableDesCourriers({
  documents,
  entete,
}: {
  documents: PatientDocument[]
  entete: EnteteCourrier
}) {
  if (documents.length === 0) {
    return null
  }
  return (
    <section
      aria-label="Courriers du dossier"
      className="overflow-hidden rounded-lg border border-border bg-white"
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-text-light">
            <th className="px-4 py-2.5 font-semibold">Courrier</th>
            <th className="px-4 py-2.5 font-semibold">Destinataires</th>
            <th className="px-4 py-2.5 font-semibold">Établi par</th>
            <th className="px-4 py-2.5 font-semibold">Date</th>
            <th className="px-4 py-2.5">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {documents.map((d) => {
            const principal = principalDe(d)
            const copies = copiesDe(d)
            return (
              <tr key={d.id} className="border-t border-border">
                <td className="px-4 py-2.5">
                  <span className="flex items-center gap-2 font-semibold">
                    <FileText
                      aria-hidden
                      className="size-4 shrink-0 text-text-light"
                    />
                    {d.title}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  {principal?.nom ?? '—'}
                  {copies.length > 0 && (
                    <span className="text-text-light">
                      {' '}
                      · copie {copies.map((c) => c.nom).join(', ')}
                    </span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-text-light">
                  {d.authorName ?? '—'}
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap text-text-light">
                  {dayjs(d.createdAt).format('DD/MM/YYYY')}
                </td>
                <td className="px-4 py-2.5 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Télécharger ${d.title}`}
                    onClick={() =>
                      telechargerCourrier(
                        { document: d, ...entete },
                        nomDeFichier(d),
                      )
                    }
                  >
                    <Download aria-hidden className="size-4" />
                  </Button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

type Choisi = DestinataireCourrier & { cle: string }

const depuisCorrespondant = (
  c: Omit<Correspondant, 'patientCount'>,
  copie: boolean,
  qualite?: string | null,
): Choisi => ({
  cle: c.id,
  copie,
  nom: c.name,
  qualite: qualite ?? c.specialty,
  adresse: c.address,
  mssante: c.mssante,
  correspondentId: c.id,
})

function NouveauCourrier({
  patient,
  entete,
  onFermer,
}: {
  patient: Patient
  entete: EnteteCourrier
  onFermer: () => void
}) {
  const { templates } = useLetterTemplatesQuery()
  const { liens } = useCorrespondantsDuDossierQuery(patient.id)
  const { data: portail } = usePatientPortalQuery(patient.id)
  const envoi = useEnvoiDuCourrier(patient.id, entete)

  const [modeleId, setModeleId] = useState<string | null>(null)
  const [texte, setTexte] = useState<string | null>(null)
  const [choisis, setChoisis] = useState<Choisi[] | null>(null)
  const [telecharger, setTelecharger] = useState(true)
  const [deposer, setDeposer] = useState(true)
  const modele = templates.find((t) => t.id === modeleId) ?? templates[0]

  const traitant = liens.find((l) => l.isTreatingPhysician)
  // Par défaut, le médecin traitant en destinataire principal.
  const destinataires: Choisi[] =
    choisis ??
    (traitant
      ? [depuisCorrespondant(traitant.correspondent, false, 'Médecin traitant')]
      : [])
  const principal = destinataires.find((d) => !d.copie)
  const copies = destinataires.filter((d) => d.copie)
  const patientDestinataire = destinataires.some((d) => d.patient)
  const espaceActif = Boolean(portail?.account && !portail.account.revokedAt)

  const { valeurs, finIncomplete } = useFusion(patient, principal, traitant)
  const contenu = texte ?? (modele ? fusionner(modele.body, valeurs) : '')

  const ajouter = (choix: Choix, copie: boolean) => {
    const nouveau: Choisi =
      choix.type === 'patient'
        ? {
            cle: 'patient',
            copie,
            nom: nomDuPatient(patient),
            qualite: 'Patient',
            patient: true,
          }
        : depuisCorrespondant(
            choix.correspondant,
            copie,
            liens.find((l) => l.correspondentId === choix.correspondant.id)
              ?.isTreatingPhysician
              ? 'Médecin traitant'
              : undefined,
          )
    // Un seul destinataire principal : en choisir un autre remplace le précédent.
    setChoisis([
      ...destinataires.filter(
        (d) => d.cle !== nouveau.cle && (copie || d.copie),
      ),
      nouveau,
    ])
  }
  const retirer = (cle: string) =>
    setChoisis(destinataires.filter((d) => d.cle !== cle))

  const exclus = new Set(destinataires.map((d) => d.cle))
  const optionPatient = exclus.has('patient')
    ? null
    : {
        nom: nomDuPatient(patient),
        detail: espaceActif ? 'Espace patient actif' : undefined,
      }
  const generer = async () => {
    if (!modele) {
      return
    }
    const fait = await envoi.envoyer({
      titre: modele.name,
      contenu,
      destinataires: destinataires.map(({ cle: _cle, ...r }) => r),
      liens,
      telecharger,
      deposer: patientDestinataire && espaceActif && deposer,
    })
    if (fait) {
      onFermer()
    }
  }

  return (
    <section
      aria-label="Nouveau courrier"
      className="grid grid-cols-1 gap-5 rounded-lg border border-border bg-white p-4 xl:grid-cols-[400px_1fr]"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="courrier-modele">Modèle</Label>
          <Select
            id="courrier-modele"
            clearable={false}
            options={templates.map((t) => ({ value: t.id, label: t.name }))}
            value={modele?.id ?? ''}
            onValueChange={(v) => {
              setModeleId(v)
              setTexte(null)
            }}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium">Destinataires</span>
            <span className="text-xs text-text-light">
              depuis les correspondants du dossier
            </span>
          </div>
          <LigneDestinataires
            libelle="À"
            destinataires={principal ? [principal] : []}
            onRetirer={retirer}
            ajout={
              <ChoixCorrespondant
                dossier={liens}
                exclus={exclus}
                patient={optionPatient}
                onChoisir={(c) => ajouter(c, false)}
              >
                <BoutonAjout libelle="Choisir le destinataire" />
              </ChoixCorrespondant>
            }
          />
          <LigneDestinataires
            libelle="Copie"
            destinataires={copies}
            onRetirer={retirer}
            ajout={
              <ChoixCorrespondant
                dossier={liens}
                exclus={exclus}
                patient={optionPatient}
                onChoisir={(c) => ajouter(c, true)}
              >
                <BoutonAjout libelle="Ajouter une copie" />
              </ChoixCorrespondant>
            }
          />
          {!principal && liens.length === 0 && (
            <p className="text-xs text-text-light">
              Aucun correspondant dans ce dossier : choisissez-en un dans le
              carnet du service ou saisissez-le, il y sera ajouté.
            </p>
          )}
        </div>

        <OptionsEnvoi
          telecharger={telecharger}
          onTelecharger={() => setTelecharger((v) => !v)}
          deposer={deposer}
          onDeposer={() => setDeposer((v) => !v)}
          patientDestinataire={patientDestinataire}
          espaceActif={espaceActif}
        />

        {finIncomplete && (
          <p className="text-xs text-text-light">
            Le bilan final n'est pas encore rempli : les compétences « fin »
            reprennent l'évaluation en cours.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            onClick={generer}
            disabled={!(modele && contenu.trim() && principal)}
            isLoading={envoi.enCours}
          >
            <Send aria-hidden className="size-4" />
            Générer le courrier
          </Button>
          <Button variant="outline" onClick={onFermer}>
            Annuler
          </Button>
        </div>
        <p className="text-xs text-text-light">
          Le courrier est rangé dans le dossier ; la génération est journalisée.
        </p>
      </div>

      <ApercuPapier
        entete={entete}
        principal={principal}
        copies={copies}
        titre={modele?.name ?? ''}
        contenu={contenu}
        onContenu={setTexte}
      />
    </section>
  )
}

// Les champs de fusion du courrier : dossier, séances, suivi éducatif, destinataire.
function useFusion(
  patient: Patient,
  principal: DestinataireCourrier | undefined,
  traitant: CorrespondantDuDossier | undefined,
) {
  const { serviceFile } = usePatientServiceFileQuery(patient.id)
  const { competences } = useCompetencesQuery()
  const { slots } = usePatientSlotsQuery(patient.id)
  const user = useAuthStore((st) => st.user)
  const context = useAuthStore((st) => st.context)
  const education = educationDe(serviceFile?.education)
  const seances = [
    ...seancesParThematique(slots ?? [], patient.id).values(),
  ].reduce(
    (acc, v) => ({
      suivies: acc.suivies + v.suivies,
      prevues: acc.prevues + v.prevues,
    }),
    { suivies: 0, prevues: 0 },
  )
  const valeurs = valeursDeFusion({
    patient,
    programme: context?.serviceName ?? '',
    debut: serviceFile?.entryDate ?? premiereSeance(slots ?? [], patient.id),
    fin: serviceFile?.exitDate,
    seances,
    education,
    competences,
    signature: [user?.firstName, user?.lastName].filter(Boolean).join(' '),
    destinataire: principal,
    medecin: traitant && {
      nom: traitant.correspondent.name,
      adresse: traitant.correspondent.address,
      rpps: traitant.correspondent.rpps,
    },
  })
  const finIncomplete = competences.some(
    (c) =>
      education.evaluations[c.id]?.en_cours &&
      !education.evaluations[c.id]?.fin,
  )

  return { valeurs, finIncomplete }
}

// Range le courrier, lie au dossier les correspondants pris dans le carnet, puis le remet.
function useEnvoiDuCourrier(patientID: string, entete: EnteteCourrier) {
  const { share } = usePatientPortalMutations(patientID)
  const { createDocument } = useCourrierMutations()
  const { lier } = useCorrespondantMutations()
  const envoyer = async ({
    titre,
    contenu,
    destinataires,
    liens,
    telecharger,
    deposer,
  }: {
    titre: string
    contenu: string
    destinataires: DestinataireCourrier[]
    liens: CorrespondantDuDossier[]
    telecharger: boolean
    deposer: boolean
  }) => {
    try {
      const lies = new Set(liens.map((l) => l.correspondentId))
      const aLier = destinataires.filter(
        (r) => r.correspondentId && !lies.has(r.correspondentId),
      )
      for (const r of aLier) {
        await lier.mutateAsync({
          patientID,
          correspondentId: r.correspondentId as string,
          role: r.copie ? null : 'Destinataire des courriers',
        })
      }
      const d = await createDocument.mutateAsync({
        patientID,
        title: titre,
        recipient: destinataires.find((r) => !r.copie)?.nom ?? null,
        recipients: destinataires,
        content: contenu,
      })
      if (telecharger) {
        await telechargerCourrier({ document: d, ...entete }, nomDeFichier(d))
      }
      if (deposer) {
        const blob = await blobDuCourrier({ document: d, ...entete })
        await share.mutateAsync({
          title: d.title,
          fileName: nomDeFichier(d),
          mimeType: 'application/pdf',
          base64: await toBase64(blob),
        })
      }
      return true
    } catch {
      // Annoncé par les mutations.
      return false
    }
  }
  return {
    envoyer,
    enCours: lier.isPending || createDocument.isPending || share.isPending,
  }
}

function OptionsEnvoi({
  telecharger,
  onTelecharger,
  deposer,
  onDeposer,
  patientDestinataire,
  espaceActif,
}: {
  telecharger: boolean
  onTelecharger: () => void
  deposer: boolean
  onDeposer: () => void
  patientDestinataire: boolean
  espaceActif: boolean
}) {
  const possible = patientDestinataire && espaceActif
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">Envoi</legend>
      <CaseACocher coche={telecharger} onChange={onTelecharger}>
        <span className="text-sm">Télécharger le PDF</span>
      </CaseACocher>
      <CaseACocher
        coche={possible && deposer}
        disabled={!possible}
        onChange={onDeposer}
      >
        <span className={cn('text-sm', !possible && 'text-text-light')}>
          Déposer la copie du patient dans son espace
          {patientDestinataire && !espaceActif && (
            <span className="block text-xs">Pas d'espace patient actif.</span>
          )}
          {!patientDestinataire && (
            <span className="block text-xs">
              Ajoutez le patient en copie pour la lui remettre.
            </span>
          )}
        </span>
      </CaseACocher>
      <CaseACocher coche={false} disabled>
        <span className="text-sm text-text-light">
          MSSanté aux médecins{' '}
          <span className="rounded bg-muted px-1.5 text-xs">Bientôt</span>
        </span>
      </CaseACocher>
    </fieldset>
  )
}

function BoutonAjout({ libelle, ...props }: { libelle: string }) {
  return (
    <button
      type="button"
      aria-label={libelle}
      title={libelle}
      className="flex size-7 cursor-pointer items-center justify-center rounded-full text-primary hover:bg-primary/10"
      {...props}
    >
      <Plus aria-hidden className="size-4" />
    </button>
  )
}

function LigneDestinataires({
  libelle,
  destinataires,
  onRetirer,
  ajout,
}: {
  libelle: string
  destinataires: Choisi[]
  onRetirer: (cle: string) => void
  ajout: ReactNode
}) {
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-md border border-border px-2 py-1.5">
      <span className="w-11 shrink-0 text-sm text-text-light">{libelle}</span>
      {destinataires.map((d) => (
        <span
          key={d.cle}
          className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-card pr-1 pl-0.5 text-sm"
        >
          <PastilleCorrespondant
            specialty={d.qualite}
            patient={d.patient}
            className="size-5"
          />
          <span className="font-semibold">{d.nom}</span>
          {d.qualite && (
            <span className="text-xs text-text-light">
              {d.qualite.toLowerCase()}
            </span>
          )}
          <button
            type="button"
            aria-label={`Retirer ${d.nom}`}
            onClick={() => onRetirer(d.cle)}
            className="flex size-5 cursor-pointer items-center justify-center rounded-full text-text-light hover:bg-muted"
          >
            <X aria-hidden className="size-3" />
          </button>
        </span>
      ))}
      {ajout}
    </div>
  )
}

// Le courrier tel qu'il sortira : en-tête, bloc destinataire, texte modifiable, ligne des copies.
function ApercuPapier({
  entete,
  principal,
  copies,
  titre,
  contenu,
  onContenu,
}: {
  entete: EnteteCourrier
  principal?: Choisi
  copies: Choisi[]
  titre: string
  contenu: string
  onContenu: (t: string) => void
}) {
  const [fond, encre] = teinteDe(entete.etablissement || entete.service || 'E')
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-muted p-4">
      <div className="rounded border border-border bg-white px-8 py-7 font-[Helvetica,Arial,sans-serif] text-[13px] leading-relaxed text-[#1f2937] shadow-sm">
        <div className="mb-5 flex items-center gap-2.5 border-b-2 border-[#1d4ed8] pb-2.5">
          <span
            aria-hidden
            className="flex size-8 items-center justify-center rounded-md text-xs font-bold"
            style={{ backgroundColor: fond, color: encre }}
          >
            {initiales(entete.etablissement || entete.service || 'E')}
          </span>
          <span className="text-xs leading-snug">
            <b>{entete.etablissement}</b>
            <br />
            <span className="text-text-light">
              {[entete.service, entete.telephone && `Tél. ${entete.telephone}`]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
        </div>
        <div className="mb-5 ml-[52%] min-h-12 text-[12.5px]">
          {principal ? (
            <>
              <b>{principal.nom}</b>
              {principal.qualite && <div>{principal.qualite}</div>}
              {principal.adresse && (
                <div className="whitespace-pre-line">{principal.adresse}</div>
              )}
            </>
          ) : (
            <span className="text-text-light">Destinataire à choisir</span>
          )}
        </div>
        <p className="mb-3">Le {dayjs().format('DD/MM/YYYY')}</p>
        <p className="mb-3">
          <b>Objet : </b>
          {titre}
        </p>
        <textarea
          aria-label="Texte du courrier"
          value={contenu}
          onChange={(e) => onContenu(e.target.value)}
          className="field-sizing-content block min-h-60 w-full resize-none rounded border border-transparent bg-transparent p-0 outline-none hover:border-dashed hover:border-border focus:border-dashed focus:border-primary/40"
        />
        {copies.length > 0 && (
          <p className="mt-4 text-[11px] text-text-light">
            Copie :{' '}
            {copies
              .map((c) =>
                [c.nom, c.qualite?.toLowerCase()].filter(Boolean).join(', '),
              )
              .join(' · ')}
          </p>
        )}
      </div>
      <p className="flex items-center gap-1.5 text-xs text-text-light">
        <Pencil aria-hidden className="size-3.5" />
        Le texte se modifie directement dans l'aperçu.
      </p>
    </div>
  )
}
