import { Button } from '@etepea/ui/button'
import { TextArea } from '@etepea/ui/input'
import { PDFDownloadLink } from '@react-pdf/renderer'
import dayjs from 'dayjs'
import { ClipboardList, Download } from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  EtatEnregistrement,
  type EtatSauvegarde,
  useSaisieDifferee,
} from '@/components/settings/editeur.tsx'
import { useCan } from '@/hooks/useCan.ts'
import { educationDe, seancesParThematique } from '@/libs/education.ts'
import {
  useBilanQuery,
  useCompetencesQuery,
  useEducationMutation,
} from '@/queries/useCompetence.ts'
import { useDiagnosticTemplatesQuery } from '@/queries/useDiagnosticEducatif.ts'
import { usePatientPortalSettingsQuery } from '@/queries/usePatientPortal.ts'
import { usePatientSlotsQuery } from '@/queries/useSlot.ts'
import { useThematicQueries } from '@/queries/useThematic.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import type { Patient } from '@/types/patient.ts'
import type { Slot } from '@/types/slot.ts'
import BilanPDF, { type PartiesDuBilan } from './bilan.pdf.tsx'
import {
  EnvoiMssante,
  FenetrePdf,
  NoteDuDocument,
  PartieDuDocument,
  RemiseEspacePatient,
} from './fenetrePdf.tsx'

const PARTIES: { cle: keyof PartiesDuBilan; label: string }[] = [
  { cle: 'diagnostic', label: 'Diagnostic éducatif' },
  { cle: 'competences', label: 'Compétences et objectifs' },
  { cle: 'seances', label: 'Séances suivies' },
  { cle: 'suite', label: 'Suite proposée' },
]

// Ce que chaque partie ajoute, lu dans les mêmes données que le PDF.
const detailsDuBilan = (
  diagnostics: { title?: string | null; createdAt: string }[],
  education: ReturnType<typeof educationDe>,
  { slots, patientId }: { slots: Slot[]; patientId: string },
): Record<keyof PartiesDuBilan, string> => {
  const dernier = [...diagnostics].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  )[0]
  const objectifs = education.objectifs.filter((o) => o.statut !== 'abandonne')
  const atteints = objectifs.filter((o) => o.statut === 'atteint').length
  const totaux = [...seancesParThematique(slots, patientId).values()].reduce(
    (acc, v) => ({
      suivies: acc.suivies + v.suivies,
      prevues: acc.prevues + v.prevues,
    }),
    { suivies: 0, prevues: 0 },
  )
  const s = (n: number) => (n > 1 ? 's' : '')
  return {
    diagnostic: dernier
      ? `${dernier.title ?? 'Sans titre'} du ${dayjs(dernier.createdAt).format('DD/MM/YYYY')}`
      : 'Aucun diagnostic pour ce patient',
    competences: `${objectifs.length} objectif${s(objectifs.length)} · ${atteints} atteint${s(atteints)}`,
    seances: `${totaux.suivies} sur ${totaux.prevues} prévue${s(totaux.prevues)}`,
    suite: 'Texte libre, ci-dessous',
  }
}

const etatDeLaSuite = (
  enSaisie: boolean,
  mutation: { isPending: boolean; isError: boolean },
): EtatSauvegarde => {
  if (enSaisie || mutation.isPending) {
    return 'en-cours'
  }
  return mutation.isError ? 'a-corriger' : 'enregistre'
}

// La première séance du patient : début de son programme, dans l'identité du document.
const premiereSeance = (slots: Slot[], patientId: string): string | null =>
  slots
    .filter((slot) =>
      slot.appointments?.some((rdv) =>
        rdv.appointmentPatients?.some((ap) => ap.patient?.id === patientId),
      ),
    )
    .map((slot) => slot.startDate)
    .sort()[0] ?? null

export default function BilanPdfModal({
  patient,
  onClose,
}: {
  patient: Patient
  onClose: () => void
}) {
  const canWrite = useCan('clinical:write')
  const canReadClinical = useCan('clinical:read')
  const canShare = useCan('patient-portal:manage')
  const { bilan } = useBilanQuery(patient.id)
  const { competences } = useCompetencesQuery()
  const { templates } = useDiagnosticTemplatesQuery()
  const { templates: supprimes } = useDiagnosticTemplatesQuery(true)
  const { thematics } = useThematicQueries()
  const { slots } = usePatientSlotsQuery(patient.id)
  const enregistrer = useEducationMutation(patient.id)
  const user = useAuthStore((st) => st.user)
  const context = useAuthStore((st) => st.context)

  const [parties, setParties] = useState<PartiesDuBilan>({
    diagnostic: canReadClinical,
    competences: canReadClinical,
    seances: true,
    suite: canReadClinical,
  })
  // La suite enregistrée dans cette fenêtre ; elle prime sur le dossier rechargé.
  const [suite, setSuite] = useState<string | null>(null)
  const education = educationDe(bilan?.education)
  const suiteEnregistree = suite ?? education.suiteProposee ?? ''
  // Enregistrée après une courte pause de frappe, comme dans les éditeurs ; le PDF suit.
  const {
    saisie,
    changer,
    valider: validerLaSuite,
  } = useSaisieDifferee(suiteEnregistree, (v) => {
    setSuite(v)
    if (canWrite) {
      enregistrer.mutate({ ...education, suiteProposee: v })
    }
  })

  // Le téléphone du service, en tête du document (Réglages › Espace patient).
  const { data: reglages } = usePatientPortalSettingsQuery()

  const document = useMemo(() => {
    if (!bilan) {
      return null
    }
    const edu = educationDe(bilan.education)
    // Le plus récent : celui qui décrit le patient aujourd'hui.
    const diagnostic = [...bilan.diagnostics].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    )[0]
    const parThematique = seancesParThematique(slots ?? [], patient.id)
    const nom = new Map((thematics ?? []).map((t) => [t.id, t.name]))
    return (
      <BilanPDF
        patient={patient}
        parties={parties}
        etablissement={
          user?.establishments.find((e) => e.id === context?.establishmentId)
            ?.name ?? ''
        }
        service={context?.serviceName ?? ''}
        auteur={[user?.firstName, user?.lastName].filter(Boolean).join(' ')}
        diagnostic={diagnostic}
        modele={[...(templates ?? []), ...(supprimes ?? [])].find(
          (t) => t.id === diagnostic?.templateId,
        )}
        education={{ ...edu, suiteProposee: suite ?? edu.suiteProposee }}
        competences={competences}
        seances={[...parThematique]
          .filter(([, v]) => v.prevues)
          .map(([id, v]) => ({ nom: nom.get(id) ?? 'Sans thématique', ...v }))
          .sort((a, b) => b.prevues - a.prevues)}
        telephone={reglages?.phone ?? null}
        debut={premiereSeance(slots ?? [], patient.id)}
        total={[...parThematique.values()].reduce(
          (acc, v) => ({
            suivies: acc.suivies + v.suivies,
            prevues: acc.prevues + v.prevues,
          }),
          { suivies: 0, prevues: 0 },
        )}
      />
    )
  }, [
    bilan,
    parties,
    suite,
    competences,
    templates,
    supprimes,
    slots,
    thematics,
    patient,
    user,
    context,
    reglages,
  ])

  const fileName = `bilan-${patient.lastName}-${patient.firstName}-${dayjs().format('YYYY-MM-DD')}.pdf`

  const details = detailsDuBilan(bilan?.diagnostics ?? [], education, {
    slots: slots ?? [],
    patientId: patient.id,
  })
  const etat = etatDeLaSuite(saisie !== suiteEnregistree, enregistrer)

  return (
    <FenetrePdf
      actions={
        <>
          {document ? (
            <PDFDownloadLink document={document} fileName={fileName}>
              {({ loading }) => (
                <Button className="w-full" disabled={loading}>
                  <Download className="h-4 w-4" />
                  {loading ? 'Génération…' : 'Télécharger le PDF'}
                </Button>
              )}
            </PDFDownloadLink>
          ) : (
            <Button className="w-full" disabled>
              <Download className="h-4 w-4" />
              Télécharger le PDF
            </Button>
          )}
          {canShare && (
            <RemiseEspacePatient
              document={document}
              fileName={fileName}
              patientId={patient.id}
              pret
              titre="Bilan éducatif"
            />
          )}
          <EnvoiMssante />
        </>
      }
      document={document}
      icone={ClipboardList}
      onClose={onClose}
      reglages={
        <>
          <div className="flex flex-col">
            {PARTIES.map(({ cle, label }) => (
              <PartieDuDocument
                bloquee={cle !== 'seances' && !canReadClinical}
                coche={parties[cle]}
                detail={
                  cle !== 'seances' && !canReadClinical
                    ? 'Réservé aux personnes qui lisent le clinique'
                    : details[cle]
                }
                id={`bilan-partie-${cle}`}
                key={cle}
                libelle={label}
                onChange={(coche) =>
                  setParties((p) => ({ ...p, [cle]: coche }))
                }
              />
            ))}
          </div>

          {parties.suite && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  className="font-semibold text-foreground text-sm"
                  htmlFor="bilan-suite"
                >
                  Suite proposée
                </label>
                {canWrite && <EtatEnregistrement etat={etat} />}
              </div>
              <TextArea
                className="h-auto"
                disabled={!canWrite}
                id="bilan-suite"
                onBlur={validerLaSuite}
                onChange={(e) => changer(e.target.value)}
                rows={4}
                value={saisie}
              />
              <p className="text-text-light text-xs">
                Gardée dans le dossier : elle reviendra au prochain bilan.
              </p>
            </div>
          )}

          <NoteDuDocument>
            {canReadClinical
              ? 'Réponses cliniques incluses : vous avez le droit de les lire.'
              : 'Sans le droit de lire les données cliniques, le bilan ne contient que les séances suivies.'}{' '}
            L'export est noté dans le journal des consultations.
          </NoteDuDocument>
        </>
      }
      sousTitre={`${patient.lastName.toUpperCase()} ${patient.firstName} · à importer dans le DPI ou à remettre au médecin traitant`}
      titre="Bilan éducatif"
      vide="Préparation du bilan…"
    />
  )
}
