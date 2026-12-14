import { Document } from '@react-pdf/renderer'

import type { Patient, PatientPathway } from '../../../../types/patient.ts'
import type { SourcesImages } from '../../../../types/pdfAsset.ts'
import type { PdfDesignContent } from '../../../../types/pdfDesign.ts'
import type { Slot } from '../../../../types/slot.ts'
import { pagesOf } from '../../pdf-design/render-pdf.tsx'

interface ProgrammePDFProps {
  patient: Patient
  upcomingSlots: Slot[]
  encartSlots?: Slot[]
  pathways: PatientPathway[]
  design: PdfDesignContent
  serviceName: string
  forbiddenWeekStarts: string[]
  noticeByThematicId: Map<string, string>
  hideTimeAxis?: boolean
  // Les octets des images deposees que ce design reclame. Sans eux, une image deposee ne sort
  // pas du PDF du patient — alors qu'elle s'affiche dans l'editeur.
  sources?: SourcesImages
}

export default function ProgrammePDF({
  patient,
  upcomingSlots,
  encartSlots,
  pathways,
  design,
  serviceName,
  forbiddenWeekStarts,
  noticeByThematicId,
  hideTimeAxis,
  sources,
}: ProgrammePDFProps) {
  return (
    <Document>
      {pagesOf(
        design,
        { patient, pathways, upcomingSlots, encartSlots, serviceName },
        {
          upcomingSlots,
          patientId: patient.id,
          forbiddenWeekStarts,
          noticeByThematicId,
          hideTimeAxis,
        },
        sources,
      )}
    </Document>
  )
}
