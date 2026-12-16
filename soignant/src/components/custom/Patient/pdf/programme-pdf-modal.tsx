import { Button } from '@etepea/ui/button'
import { Select } from '@etepea/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@etepea/ui/toggleGroup'
import { PDFDownloadLink } from '@react-pdf/renderer'
import dayjs from 'dayjs'
import { CalendarRange, Download } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useCan } from '../../../../hooks/useCan.ts'
import { useForbiddenWeekQueries } from '../../../../queries/useForbiddenWeek.ts'
import { usePatientPathwaysQuery } from '../../../../queries/usePatient.tsx'
import { useSourcesImages } from '../../../../queries/usePdfAsset.ts'
import { usePdfDesignQueries } from '../../../../queries/usePdfDesign.ts'
import {
  usePatientPathwaySlotsQuery,
  usePatientSlotsQuery,
} from '../../../../queries/useSlot.ts'
import { useThematicQueries } from '../../../../queries/useThematic.ts'
import { scopedStorageName } from '../../../../store/scopedStorage.ts'
import { useAuthStore } from '../../../../store/useAuthStore.ts'
import type { Patient } from '../../../../types/patient.ts'
import type { PdfDesignSummary } from '../../../../types/pdfDesignList.ts'
import type { Slot } from '../../../../types/slot.ts'
import { assetIdsDe } from '../../pdf-design/assets.ts'
import {
  FenetrePdf,
  NoteDuDocument,
  PartieDuDocument,
  RemiseEspacePatient,
} from './fenetrePdf.tsx'
import ProgrammePDF from './programme.pdf.tsx'

// Ceux du service d'abord, puis les presets. Un BROUILLON n'apparait pas : il se compose dans
// les reglages du service, il ne part pas encore chez un patient. Exporte pour etre tenu par
// un test : c'est la seule chose qui empeche un design non termine de sortir chez un patient.
export const designsProposables = (
  designs: PdfDesignSummary[],
  presets: PdfDesignSummary[],
): PdfDesignSummary[] => [
  ...designs.filter((design) => !design.isDraft),
  ...presets,
]

// Le choix explicite, sinon le design par defaut du service, sinon le premier disponible —
// et les presets viennent apres les designs, donc « le premier disponible » est un preset des
// que le service n'a plus de design a lui. C'est ce qui fait qu'un service dont le design par
// defaut vient d'etre supprime continue de produire un PDF au lieu d'afficher « aucun design ».
// Exporte pour etre tenu par un test : ce repli est le Review Focus 3 de l'etape 2, et il ne
// se prouve pas depuis le back, qui ne sait rien de l'ordre de cette liste.
export const chooseDesign = (
  disponibles: PdfDesignSummary[],
  choisiId: string | null,
): PdfDesignSummary | undefined =>
  disponibles.find((design) => design.id === choisiId) ??
  disponibles.find((design) => design.isDefault) ??
  disponibles[0]

// Le dernier design choisi, par service : ses identifiants n'ont pas de sens ailleurs.
const designMemoKey = () =>
  scopedStorageName('programme-pdf-design', useAuthStore.getState().context)

const lireDernierDesign = (): string | null => {
  try {
    return localStorage.getItem(designMemoKey())
  } catch {
    return null
  }
}

// Seances a venir (defaut) ou programme complet depuis la premiere seance.
export type PorteeRdv = 'a-venir' | 'tous'

export const creneauxDuProgramme = (
  slots: Slot[] | undefined,
  patientId: string,
  portee: PorteeRdv,
  now: dayjs.Dayjs = dayjs(),
): Slot[] =>
  (slots ?? [])
    .filter((slot) =>
      slot.appointments?.some((appointment) =>
        appointment.appointmentPatients?.some(
          (ap) => ap.patient.id === patientId,
        ),
      ),
    )
    .filter((s) => portee === 'tous' || dayjs(s.startDate).isAfter(now))
    .sort((a, b) => dayjs(a.startDate).diff(dayjs(b.startDate)))

// L'encart rendez-vous lit aussi les creneaux internes des parcours, ou le patient n'est pas inscrit.
export const creneauxDeLEncart = (
  programme: Slot[],
  slotsDesParcours: Slot[] | undefined,
  portee: PorteeRdv,
  now: dayjs.Dayjs = dayjs(),
): Slot[] => {
  const ids = new Set(programme.map((slot) => slot.id))
  const internes = (slotsDesParcours ?? []).filter(
    (slot) =>
      !ids.has(slot.id) &&
      !slot.archivedAt &&
      (portee === 'tous' || dayjs(slot.startDate).isAfter(now)),
  )
  return [...programme, ...internes]
}

interface ProgrammePDFModalProps {
  patient: Patient
  onClose: () => void
  previewMode?: boolean // true = affiche le viewer, false = télécharge directement
}

export default function ProgrammePDFModal({
  patient,
  onClose,
  previewMode = true,
}: ProgrammePDFModalProps) {
  const { slots } = usePatientSlotsQuery(patient?.id)
  const { slots: slotsDesParcours } = usePatientPathwaySlotsQuery(patient?.id)
  const { pathways = [] } = usePatientPathwaysQuery(patient.id)
  const { forbiddenWeeks } = useForbiddenWeekQueries()
  const { thematics } = useThematicQueries()
  const { presets, designs } = usePdfDesignQueries()
  const canShare = useCan('patient-portal:manage')

  // Le nom du service vient du contexte de tenant, pose par le layout de route.
  const serviceName = useAuthStore((state) => state.context?.serviceName) ?? ''

  const [selectedDesignId, setSelectedDesignId] = useState<string | null>(
    lireDernierDesign,
  )

  const availableDesigns = useMemo<PdfDesignSummary[]>(
    () => designsProposables(designs, presets),
    [designs, presets],
  )

  const selectedDesign = useMemo(
    () => chooseDesign(availableDesigns, selectedDesignId),
    [availableDesigns, selectedDesignId],
  )

  const [portee, setPortee] = useState<PorteeRdv>('a-venir')
  const [showTimeAxis, setShowTimeAxis] = useState(false)

  const patientSlots = useMemo(
    () => (patient ? creneauxDuProgramme(slots, patient.id, portee) : []),
    [slots, patient, portee],
  )

  const encartSlots = useMemo(
    () => creneauxDeLEncart(patientSlots, slotsDesParcours, portee),
    [patientSlots, slotsDesParcours, portee],
  )

  // Les semaines interdites signalent les fermetures du service entre deux
  // semaines du programme.
  const forbiddenWeekStarts = useMemo(
    () => (forbiddenWeeks ?? []).map((week) => week.startOfWeek),
    [forbiddenWeeks],
  )

  // Les thematiques sans consigne n'entrent pas dans la map : le calendrier
  // n'a ainsi qu'un seul cas a tester par creneau.
  const noticeByThematicId = useMemo(() => {
    const entries = (thematics ?? [])
      .filter((thematic) => thematic.pdfNotice?.trim())
      .map(
        (thematic) => [thematic.id, thematic.pdfNotice?.trim() ?? ''] as const,
      )
    return new Map(entries)
  }, [thematics])

  // Les octets des images deposees du design choisi : c'est ici que sort le VRAI PDF.
  const { sources, enAttente: imagesEnAttente } = useSourcesImages(
    selectedDesign ? assetIdsDe(selectedDesign.content) : [],
  )

  const fileName = `programme-${patient.lastName}-${patient.firstName}-${dayjs.utc().format('YYYY-MM-DD')}.pdf`

  const pdfDocument = useMemo(
    () =>
      selectedDesign ? (
        <ProgrammePDF
          patient={patient}
          upcomingSlots={patientSlots}
          encartSlots={encartSlots}
          pathways={pathways}
          design={selectedDesign.content}
          serviceName={serviceName}
          forbiddenWeekStarts={forbiddenWeekStarts}
          noticeByThematicId={noticeByThematicId}
          hideTimeAxis={!showTimeAxis}
          sources={sources}
        />
      ) : null,
    [
      patient,
      patientSlots,
      encartSlots,
      pathways,
      selectedDesign,
      serviceName,
      forbiddenWeekStarts,
      noticeByThematicId,
      showTimeAxis,
      sources,
    ],
  )

  const choisirDesign = (value: string) => {
    setSelectedDesignId(value)
    try {
      localStorage.setItem(designMemoKey(), value)
    } catch {
      // Stockage indisponible : le choix vaut pour cette ouverture seulement.
    }
  }
  const aVenir = creneauxDuProgramme(slots, patient.id, 'a-venir').length
  const tous = creneauxDuProgramme(slots, patient.id, 'tous').length

  return (
    <FenetrePdf
      actions={
        <>
          {pdfDocument ? (
            <PDFDownloadLink document={pdfDocument} fileName={fileName}>
              {({ loading }) => (
                // `loading` ne parle que du blob, jamais des octets des images en vol — et
                // le premier blob est rapide PRECISEMENT parce qu'il n'a aucune image a
                // decoder. Sans `imagesEnAttente`, un clic dans la seconde remet au patient
                // un programme sans le logo du service, sans aucun signe.
                <Button
                  className="w-full"
                  disabled={loading || imagesEnAttente}
                >
                  <Download className="h-4 w-4" />
                  {loading || imagesEnAttente
                    ? 'Génération...'
                    : 'Télécharger le PDF'}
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
              document={pdfDocument}
              fileName={fileName}
              patientId={patient.id}
              pret={!imagesEnAttente}
              titre="Programme de vos séances"
            />
          )}
        </>
      }
      apercu={previewMode}
      document={pdfDocument}
      icone={CalendarRange}
      onClose={onClose}
      reglages={
        <>
          {availableDesigns.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <label
                className="font-semibold text-foreground text-sm"
                htmlFor="programme-design"
              >
                Mise en page
              </label>
              <Select
                clearable={false}
                id="programme-design"
                onValueChange={choisirDesign}
                options={availableDesigns.map((design) => ({
                  value: design.id,
                  label: design.name,
                }))}
                value={selectedDesign?.id ?? ''}
              />
              <p className="text-text-light text-xs">
                Les mises en page se composent dans Réglages › Document patient.
              </p>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <span className="font-semibold text-foreground text-sm">
              Rendez-vous
            </span>
            <ToggleGroup
              aria-label="Rendez-vous à inclure"
              onValueChange={(valeur) =>
                valeur && setPortee(valeur as PorteeRdv)
              }
              value={portee}
            >
              <ToggleGroupItem value="a-venir">
                À venir · {aVenir}
              </ToggleGroupItem>
              <ToggleGroupItem value="tous">
                Programme complet · {tous}
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          <PartieDuDocument
            coche={showTimeAxis}
            detail="Les heures en marge du calendrier"
            id="programme-echelle"
            libelle="Échelle horaire"
            onChange={setShowTimeAxis}
          />
          <NoteDuDocument>
            Les consignes des thématiques et les fermetures du service sont
            ajoutées d'elles-mêmes.
          </NoteDuDocument>
        </>
      }
      sousTitre={`${patient.lastName.toUpperCase()} ${patient.firstName} · à remettre au patient, imprimé ou dans son espace`}
      titre="Programme du patient"
      vide="Aucune mise en page de document disponible pour ce service."
    />
  )
}
