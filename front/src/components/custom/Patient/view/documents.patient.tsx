import { useMutation, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { Download, FileText, Send } from 'lucide-react'
import { useState } from 'react'

import { PatientApi } from '@/api/patient.api.ts'
import { Button } from '@/components/ui/button.tsx'
import { Input, TextArea } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Select } from '@/components/ui/select.tsx'
import { PATIENT } from '@/constants/process.constant.ts'
import { useCan } from '@/hooks/useCan.ts'
import { fusionner, valeursDeFusion } from '@/libs/courrier.ts'
import { educationDe, seancesParThematique } from '@/libs/education.ts'
import { useCompetencesQuery } from '@/queries/useCompetence.ts'
import {
  useCourrierMutations,
  useLetterTemplatesQuery,
  usePatientDocumentsQuery,
} from '@/queries/useCourrier.ts'
import { usePatientServiceFileQuery } from '@/queries/usePatientServiceFile.ts'
import { usePatientSlotsQuery } from '@/queries/useSlot.ts'
import { useAuthStore } from '@/store/useAuthStore.ts'
import type { PatientDocument } from '@/types/courrier.ts'
import type { Patient } from '@/types/patient.ts'
import { telechargerCourrier } from '../pdf/courrier.pdf.tsx'

const nomDeFichier = (d: PatientDocument) =>
  `${d.title}-${dayjs(d.createdAt).format('YYYY-MM-DD')}.pdf`.replace(
    /[^\w.-]+/g,
    '-',
  )

export default function DocumentsPatient({ patient }: { patient: Patient }) {
  const canWrite = useCan('clinical:write')
  const { documents } = usePatientDocumentsQuery(patient.id)
  const user = useAuthStore((st) => st.user)
  const context = useAuthStore((st) => st.context)
  const etablissement =
    user?.establishments.find((e) => e.id === context?.establishmentId)?.name ??
    ''
  const entete = [etablissement, context?.serviceName]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_2fr] gap-4 pb-4">
      <section className="bg-white border border-border rounded-lg p-4 flex flex-col gap-3 self-start">
        <h2 className="text-sm font-semibold">Courriers générés</h2>
        {documents.length === 0 && (
          <p className="text-sm text-text-light">Aucun courrier.</p>
        )}
        <ul className="flex flex-col divide-y divide-border">
          {documents.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2">
              <FileText className="w-4 h-4 text-text-light shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-sm truncate">{d.title}</div>
                <div className="text-xs text-text-light">
                  {dayjs(d.createdAt).format('DD/MM/YYYY')}
                  {d.authorName ? ` · ${d.authorName}` : ''} · PDF
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Télécharger ${d.title}`}
                onClick={() =>
                  telechargerCourrier({ document: d, entete }, nomDeFichier(d))
                }
              >
                <Download className="w-4 h-4" />
              </Button>
            </li>
          ))}
        </ul>
      </section>

      {canWrite && <NouveauCourrier patient={patient} entete={entete} />}
    </div>
  )
}

function NouveauCourrier({
  patient,
  entete,
}: {
  patient: Patient
  entete: string
}) {
  const { templates } = useLetterTemplatesQuery()
  const { serviceFile } = usePatientServiceFileQuery(patient.id)
  const { competences } = useCompetencesQuery()
  const { slots } = usePatientSlotsQuery(patient.id)
  const { createDocument } = useCourrierMutations()
  const user = useAuthStore((st) => st.user)
  const context = useAuthStore((st) => st.context)

  const [modeleId, setModeleId] = useState<string | null>(null)
  const [texte, setTexte] = useState<string | null>(null)
  const modele = templates.find((t) => t.id === modeleId) ?? templates[0]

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
    debut: serviceFile?.entryDate,
    fin: serviceFile?.exitDate,
    seances,
    education,
    competences,
    signature: [user?.firstName, user?.lastName].filter(Boolean).join(' '),
  })
  const contenu = texte ?? (modele ? fusionner(modele.body, valeurs) : '')
  const finIncomplete = competences.some(
    (c) =>
      education.evaluations[c.id]?.en_cours &&
      !education.evaluations[c.id]?.fin,
  )

  const generer = () => {
    if (!modele) {
      return
    }
    createDocument.mutate(
      {
        patientID: patient.id,
        title: modele.name,
        recipient: patient.treatingPhysicianName ?? null,
        content: contenu,
      },
      {
        onSuccess: (d) => {
          setTexte(null)
          telechargerCourrier({ document: d, entete }, nomDeFichier(d))
        },
      },
    )
  }

  return (
    <section className="bg-white border border-border rounded-lg p-4 flex flex-col gap-4">
      <h2 className="text-sm font-semibold">Nouveau courrier</h2>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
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
        <MedecinTraitant patient={patient} onChange={() => setTexte(null)} />
      </div>

      {finIncomplete && (
        <p className="text-xs text-text-light">
          Le bilan final n'est pas encore rempli : les compétences « fin »
          reprennent l'évaluation en cours.
        </p>
      )}

      <TextArea
        aria-label="Texte du courrier"
        rows={16}
        className="h-auto"
        value={contenu}
        onChange={(e) => setTexte(e.target.value)}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          onClick={generer}
          disabled={!(modele && contenu.trim())}
          isLoading={createDocument.isPending}
        >
          <Download className="w-4 h-4" />
          Générer le PDF
        </Button>
        <Button variant="outline" disabled title="Après l'INS qualifiée">
          <Send className="w-4 h-4" />
          Envoyer par MSSanté
          <span className="ml-1 rounded bg-muted px-1.5 text-xs">Bientôt</span>
        </Button>
      </div>
      <p className="text-xs text-text-light">
        Le PDF est rangé dans les courriers ; la génération est journalisée.
      </p>
    </section>
  )
}

function MedecinTraitant({
  patient,
  onChange,
}: {
  patient: Patient
  onChange: () => void
}) {
  const queryClient = useQueryClient()
  // Les trois champs seuls : le PATCH refuse les clés de lecture du patient.
  const enregistrer = useMutation({
    mutationFn: (
      champs: Pick<
        Patient,
        | 'treatingPhysicianName'
        | 'treatingPhysicianRpps'
        | 'treatingPhysicianAddress'
      >,
    ) => PatientApi.update({ id: patient.id, ...champs } as Patient),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: [PATIENT.GET_BY_ID, patient.id],
      }),
  })
  const [edition, setEdition] = useState(!patient.treatingPhysicianName)
  const [nom, setNom] = useState(patient.treatingPhysicianName ?? '')
  const [rpps, setRpps] = useState(patient.treatingPhysicianRpps ?? '')
  const [adresse, setAdresse] = useState(patient.treatingPhysicianAddress ?? '')

  if (!edition) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Destinataire</span>
        <div className="flex items-start justify-between gap-2 rounded-md border border-border p-2">
          <div className="text-sm">
            <div>{patient.treatingPhysicianName} · médecin traitant</div>
            <div className="text-xs text-text-light">
              {[
                patient.treatingPhysicianRpps &&
                  `RPPS ${patient.treatingPhysicianRpps}`,
                patient.treatingPhysicianAddress,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setEdition(true)}>
            Changer
          </Button>
        </div>
        <p className="text-xs text-text-light">
          Repris du dossier (médecin traitant).
        </p>
      </div>
    )
  }

  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="text-sm font-medium mb-1.5">Médecin traitant</legend>
      <Input
        aria-label="Nom du médecin traitant"
        placeholder="Dr Prénom Nom"
        value={nom}
        onChange={(e) => setNom(e.target.value)}
      />
      <div className="grid grid-cols-[1fr_2fr] gap-1.5">
        <Input
          aria-label="RPPS"
          placeholder="RPPS"
          value={rpps}
          onChange={(e) => setRpps(e.target.value)}
        />
        <Input
          aria-label="Adresse"
          placeholder="Adresse"
          value={adresse}
          onChange={(e) => setAdresse(e.target.value)}
        />
      </div>
      <Button
        size="sm"
        variant="outline"
        className="self-start"
        disabled={!nom.trim()}
        onClick={() =>
          enregistrer.mutate(
            {
              treatingPhysicianName: nom.trim(),
              treatingPhysicianRpps: rpps.trim() || null,
              treatingPhysicianAddress: adresse.trim() || null,
            },
            {
              onSuccess: () => {
                setEdition(false)
                onChange()
              },
            },
          )
        }
        isLoading={enregistrer.isPending}
      >
        Enregistrer le médecin traitant
      </Button>
    </fieldset>
  )
}
