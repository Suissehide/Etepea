import { PDFDownloadLink, PDFViewer, pdf } from '@react-pdf/renderer'
import dayjs from 'dayjs'
import { Download, Share2, X } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button.tsx'
import { TextArea } from '@/components/ui/input.tsx'
import { useCan } from '@/hooks/useCan.ts'
import { educationDe, seancesParThematique } from '@/libs/education.ts'
import {
  useBilanQuery,
  useCompetencesQuery,
  useEducationMutation,
} from '@/queries/useCompetence.ts'
import { useDiagnosticTemplatesQuery } from '@/queries/useDiagnosticEducatif.ts'
import { usePatientPortalMutations } from '@/queries/usePatientPortal.ts'
import { usePatientSlotsQuery } from '@/queries/useSlot.ts'
import { useThematicQueries } from '@/queries/useThematic.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import type { Patient } from '@/types/patient.ts'
import { toBase64 } from '../view/espacePatient.tsx'
import BilanPDF, { type PartiesDuBilan } from './bilan.pdf.tsx'

const PARTIES: { cle: keyof PartiesDuBilan; label: string }[] = [
  { cle: 'diagnostic', label: 'Diagnostic éducatif' },
  { cle: 'competences', label: 'Compétences et objectifs' },
  { cle: 'seances', label: 'Séances suivies' },
  { cle: 'suite', label: 'Suite proposée' },
]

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
  const { share } = usePatientPortalMutations(patient.id)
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
  // Saisie libre ; le PDF ne se recalcule qu'à la sortie du champ.
  const [saisie, setSaisie] = useState<string | null>(null)
  const [suite, setSuite] = useState<string | null>(null)
  const education = educationDe(bilan?.education)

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
          .filter(([, v]) => v.suivies)
          .map(([id, v]) => ({ nom: nom.get(id) ?? 'Sans thématique', ...v }))
          .sort((a, b) => b.suivies - a.suivies)}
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
  ])

  const fileName = `bilan-${patient.lastName}-${patient.firstName}-${dayjs().format('YYYY-MM-DD')}.pdf`

  return (
    <div className="fixed inset-0 z-150 flex items-center justify-center bg-black/50">
      <div className="bg-background rounded-lg shadow-xl w-[90vw] h-[90vh] flex">
        <aside className="w-80 shrink-0 border-r border-border p-4 flex flex-col gap-4 overflow-y-auto">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">Bilan éducatif</h2>
              <p className="text-xs text-text-light">
                Un PDF à importer dans le DPI ou à remettre au médecin traitant.
              </p>
            </div>
            <Button
              variant="outline"
              size="icon"
              aria-label="Fermer"
              onClick={onClose}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium mb-1">Contenu</legend>
            {PARTIES.map(({ cle, label }) => {
              const clinique = cle !== 'seances'
              return (
                <label key={cle} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={parties[cle]}
                    disabled={clinique && !canReadClinical}
                    onChange={(e) =>
                      setParties((p) => ({ ...p, [cle]: e.target.checked }))
                    }
                  />
                  {label}
                </label>
              )
            })}
          </fieldset>

          {parties.suite && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="bilan-suite" className="text-sm font-medium">
                Suite proposée
              </label>
              <TextArea
                id="bilan-suite"
                rows={4}
                className="h-auto"
                disabled={!canWrite}
                value={saisie ?? suite ?? education.suiteProposee ?? ''}
                onChange={(e) => setSaisie(e.target.value)}
                onBlur={() => {
                  if (saisie === null) {
                    return
                  }
                  setSuite(saisie)
                  setSaisie(null)
                  if (canWrite) {
                    enregistrer.mutate({ ...education, suiteProposee: saisie })
                  }
                }}
              />
            </div>
          )}

          <p className="text-xs text-text-light">
            {canReadClinical
              ? 'Les réponses cliniques sont incluses car vous avez le droit de les lire.'
              : 'Sans le droit de lire les données cliniques, le bilan ne contient que les séances suivies.'}{' '}
            L'export est noté dans le journal des consultations.
          </p>

          {document && (
            <PDFDownloadLink document={document} fileName={fileName}>
              {({ loading }) => (
                <Button className="w-full" disabled={loading}>
                  <Download className="h-4 w-4" />
                  {loading ? 'Génération...' : 'Télécharger le PDF'}
                </Button>
              )}
            </PDFDownloadLink>
          )}
          {document && canShare && (
            <Button
              className="w-full"
              variant="outline"
              isLoading={share.isPending}
              onClick={async () =>
                share.mutate({
                  title: 'Bilan éducatif',
                  fileName,
                  mimeType: 'application/pdf',
                  base64: await toBase64(await pdf(document).toBlob()),
                })
              }
            >
              <Share2 className="h-4 w-4" />
              Remettre dans l'espace patient
            </Button>
          )}
          <p className="text-xs text-text-light">
            Envoi MSSanté : bientôt, après l'INS qualifiée.
          </p>
        </aside>

        <div className="flex-1 overflow-hidden">
          {document ? (
            <PDFViewer width="100%" height="100%" showToolbar={false}>
              {document}
            </PDFViewer>
          ) : (
            <div className="h-full flex items-center justify-center text-text-light">
              Préparation du bilan…
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
