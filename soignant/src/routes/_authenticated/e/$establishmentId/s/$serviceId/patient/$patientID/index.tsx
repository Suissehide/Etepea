import { Button } from '@etepea/ui/button'
import { createFileRoute, useNavigate, useParams } from '@tanstack/react-router'
import { ArrowLeft, FileDown } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import {
  lireRechercheDuDossier,
  type RubriqueEspace,
  type SectionDuDossier,
} from '@/components/custom/Patient/dossier.ts'
import EditPatient from '@/components/custom/Patient/edit/edit.patient.tsx'
import { PatientMoreActions } from '@/components/custom/Patient/patientMoreActions.tsx'
import BilanPdfModal from '@/components/custom/Patient/pdf/bilan-pdf-modal.tsx'
import ProgrammePDFModal from '@/components/custom/Patient/pdf/programme-pdf-modal.tsx'
import DiagnosticPatient from '@/components/custom/Patient/view/diagnostic.patient.tsx'
import DocumentsPatient from '@/components/custom/Patient/view/documents.patient.tsx'
import EspacePatient from '@/components/custom/Patient/view/espacePatient.tsx'
import ObjectifsPatient from '@/components/custom/Patient/view/objectifs.patient.tsx'
import OverviewPatient from '@/components/custom/Patient/view/overview.patient.tsx'
import PlanningPatient from '@/components/custom/Patient/view/planning.patient.tsx'
import { AddPatientToPathwayForm } from '@/components/custom/popup/addPatientToPathwayForm.tsx'
import { ConfirmDeleteForm } from '@/components/custom/popup/confirmDeleteForm.tsx'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { useCan } from '@/hooks/useCan.ts'
import { splitPatientSlots } from '@/libs/slotAvailability.ts'
import {
  usePatientByIDQuery,
  usePatientMutations,
  usePatientPathwaysQuery,
} from '@/queries/usePatient.tsx'
import { usePatientSlotsQuery } from '@/queries/useSlot.ts'
import { useDiagnosticStore } from '@/store/useDiagnosticStore.ts'
import type { Patient } from '@/types/patient.ts'

// CE FICHIER A ÉTÉ DÉPLACÉ (`$patientID.tsx` → `$patientID/index.tsx`),
// PAS SEULEMENT RENOMMÉ :
// `patient/$patientID/acces.tsx` (nouveau) et `$patientID.tsx` (l'ancien
// fichier) auraient sinon partagé le MÊME segment de route sous TanStack Router — le premier
// devenant, de fait, le PARENT du second. Or `PatientDetails` ne rend jamais `<Outlet/>` : sans
// ce déplacement, `/patient/$patientID/acces` aurait matché les deux routes, rendu SEULEMENT
// `PatientDetails` (rien n'appelle `Outlet` pour afficher l'enfant), et le nouvel écran ne se
// serait jamais affiché — ni erreur au démarrage, ni test existant pour le signaler. Vérifié en
// lisant `MatchInner` (node_modules/@tanstack/react-router/dist/esm/Match.js) : un match dont la
// route déclare un `component` rend CE component, jamais un `<Outlet/>` implicite. La forme
// retenue reprend celle, déjà éprouvée dans ce même dossier, de `patient/index.tsx` +
// `patient/$patientID.tsx` : deux fichiers frères, sans fichier de layout intermédiaire — ici un
// niveau plus bas (`$patientID/index.tsx` + `$patientID/acces.tsx`), pour la même raison. Le
// chemin public ne change pas (`fullPath` reste `/patient/$patientID`, comme pour
// `patient/index.tsx` face à `patient/`) ; seul l'identifiant interne de route gagne un `/` final
// (voir `createFileRoute` et `useParams` ci-dessous), et aucun autre fichier du dépôt ne le
// référence (vérifié par recherche).
export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/patient/$patientID/',
)({
  validateSearch: lireRechercheDuDossier,
  component: PatientDetails,
})

// La section choisie dans le sommaire du panneau (maquette 47c).
function ContenuDuDossier({
  patient,
  section,
  rubrique,
  categorie,
  onCategorie,
  canReadClinical,
  onOpenPlanning,
}: {
  patient: Patient
  section: SectionDuDossier
  rubrique: RubriqueEspace
  categorie?: string
  onCategorie: (id: string) => void
  canReadClinical: boolean
  onOpenPlanning: () => void
}) {
  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Toujours monté : les saisies en cours survivent au passage d'une section à l'autre. */}
      <div className={section === 'information' ? '' : 'hidden'}>
        <EditPatient
          categorie={categorie}
          onCategorie={onCategorie}
          patient={patient}
        />
      </div>
      {section === 'overview' && (
        <OverviewPatient patient={patient} onOpenPlanning={onOpenPlanning} />
      )}
      {section === 'planning' && <PlanningPatient patient={patient} />}
      {section === 'diagnostic' && <DiagnosticPatient patient={patient} />}
      {section === 'objectifs' && canReadClinical && (
        <ObjectifsPatient patient={patient} />
      )}
      {section === 'documents' && canReadClinical && (
        <DocumentsPatient patient={patient} />
      )}
      {section === 'espace-patient' && (
        <EspacePatient patient={patient} rubrique={rubrique} />
      )}
    </div>
  )
}

function PatientDetails() {
  const navigate = useNavigate()
  // `pdf:export` n'a aucune route back : c'est une action purement front
  // (export généré dans le navigateur), gardée ici, seul endroit où elle
  // s'utilise.
  const canExportPdf = useCan('pdf:export')
  const canEnroll = useCan('appointment:write')
  const canReadClinical = useCan('clinical:read')
  const {
    section = 'overview',
    rubrique = 'fiche',
    categorie,
  } = Route.useSearch()
  const [showPDF, setShowPDF] = useState(false)
  const [showBilan, setShowBilan] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const { deletePatient, isDeletePending } = usePatientMutations()

  const { selectedId: diagnosticSelectedId, setSelectedId } =
    useDiagnosticStore()

  const { establishmentId, serviceId, patientID } = useParams({
    from: '/_authenticated/e/$establishmentId/s/$serviceId/patient/$patientID/',
  })
  const { patient, isError, isFetched } = usePatientByIDQuery(patientID)
  const ouvrir = (s: SectionDuDossier) =>
    navigate({
      to: '/e/$establishmentId/s/$serviceId/patient/$patientID',
      params: { establishmentId, serviceId, patientID },
      search: { section: s },
    })

  // Résumé sous le nom. Les deux lectures sont déjà en cache : l'aperçu les monte avec les mêmes
  // clés, et le découpage à venir/passés est la fonction qu'il utilise lui-même.
  const { slots } = usePatientSlotsQuery(patientID)
  const { pathways = [] } = usePatientPathwaysQuery(patientID)
  const aVenir = useMemo(
    () => splitPatientSlots(slots, patientID).upcoming.length,
    [slots, patientID],
  )

  // Un diagnostic choisi ou créé depuis le panneau ouvre sa section.
  // biome-ignore lint/correctness/useExhaustiveDependencies: seul le choix d'un diagnostic déclenche
  useEffect(() => {
    if (diagnosticSelectedId && section !== 'diagnostic') {
      void ouvrir('diagnostic')
    }
  }, [diagnosticSelectedId])

  useEffect(() => {
    return () => {
      setSelectedId(null)
    }
  }, [setSelectedId])

  if (isFetched && (isError || !patient)) {
    void navigate({
      to: '/e/$establishmentId/s/$serviceId/patient',
      params: { establishmentId, serviceId },
    })
    return null
  }

  return (
    <DashboardLayout components={['dossier']}>
      <div className="flex-1 bg-background flex flex-col w-full">
        <div className="flex-1 bg-background rounded-lg flex flex-col w-full gap-4 min-h-0">
          {/* `flex-wrap` : sans lui, le bloc titre est le SEUL element flexible de la ligne,
              donc il se reduit jusqu'a DISPARAITRE avant que les boutons ne cedent un pixel.
              Mesure avant correction : a 700 px de carte le nom etait deja tronque, a 560 le
              bloc titre valait zero (nom du patient invisible), et en dessous les boutons
              eux-memes s'ecrasaient. Les boutons passent desormais a la ligne. */}
          <div className="flex flex-wrap items-center gap-3.5">
            <Button
              variant="outline"
              size="icon"
              className="size-10 flex-shrink-0"
              aria-label="Retour à la liste des patients"
              onClick={() =>
                navigate({
                  to: '/e/$establishmentId/s/$serviceId/patient',
                  params: { establishmentId, serviceId },
                })
              }
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
            {/* `min-w-48` et non `min-w-0` : le nom garde une largeur lisible, et c'est ce
                plancher qui declenche le passage a la ligne des boutons. */}
            <div className="flex flex-col gap-0.5 flex-1 min-w-48">
              <h2 className="text-foreground text-2xl font-bold truncate">
                <span className="uppercase">{patient?.lastName}</span>{' '}
                {patient?.firstName}
              </h2>
              <span className="text-sm text-text-light">
                {pathways.length} parcours en cours · {aVenir} rendez-vous à
                venir
              </span>
            </div>
            <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2">
              {canExportPdf && (
                <Button
                  variant="outline"
                  size="default"
                  className="font-normal leading-tight"
                  onClick={() => setShowPDF(true)}
                >
                  <FileDown className="w-4 h-4" />
                  Générer le programme
                </Button>
              )}
              {canExportPdf && (
                <Button
                  variant="outline"
                  size="default"
                  className="font-normal leading-tight"
                  onClick={() => setShowBilan(true)}
                >
                  <FileDown className="w-4 h-4" />
                  Bilan PDF
                </Button>
              )}
              {patient && canEnroll && (
                <AddPatientToPathwayForm patient={patient} />
              )}
              <PatientMoreActions
                establishmentId={establishmentId}
                serviceId={serviceId}
                patientID={patientID}
                onDelete={() => setShowDelete(true)}
              />
            </div>
          </div>

          {patient && (
            <ContenuDuDossier
              canReadClinical={canReadClinical}
              onOpenPlanning={() => ouvrir('planning')}
              patient={patient}
              rubrique={rubrique}
              categorie={categorie}
              onCategorie={(id) =>
                navigate({
                  to: '/e/$establishmentId/s/$serviceId/patient/$patientID',
                  params: { establishmentId, serviceId, patientID },
                  search: { section: 'information', categorie: id },
                })
              }
              section={section}
            />
          )}
        </div>
      </div>

      <ConfirmDeleteForm
        open={showDelete}
        setOpen={setShowDelete}
        title="Supprimer le patient"
        description={`Voulez-vous vraiment supprimer ${patient?.lastName} ${patient?.firstName} ? Cette action est irréversible.`}
        loading={isDeletePending}
        onConfirm={() => {
          if (!patient) {
            return
          }
          deletePatient(patient.id, {
            onOptimisticDelete: () => {
              setShowDelete(false)
              void navigate({
                to: '/e/$establishmentId/s/$serviceId/patient',
                params: { establishmentId, serviceId },
              })
            },
          })
        }}
      />
      {showBilan && patient && (
        <BilanPdfModal patient={patient} onClose={() => setShowBilan(false)} />
      )}
      {showPDF && patient && (
        <ProgrammePDFModal
          patient={patient}
          onClose={() => setShowPDF(false)}
        />
      )}
    </DashboardLayout>
  )
}
