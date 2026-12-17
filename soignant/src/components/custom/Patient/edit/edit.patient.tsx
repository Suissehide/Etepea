import { Button } from '@etepea/ui/button'
import { FixedBar } from '@etepea/ui/fixedbar'
import { LoaderCircle, Save } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { SqueletteLignes } from '@/components/ui/skeleton.tsx'
import { useAppForm } from '../../../../hooks/formConfig.tsx'
import { useCan } from '../../../../hooks/useCan.ts'
import { usePatientMutations } from '../../../../queries/usePatient.tsx'
import {
  usePatientServiceFileMutations,
  usePatientServiceFileQuery,
} from '../../../../queries/usePatientServiceFile.ts'
import {
  useServiceFieldCategoriesQuery,
  useServiceFieldsQuery,
} from '../../../../queries/useServiceField.ts'
import type { Patient, UpdatePatientParams } from '../../../../types/patient.ts'
import type {
  PatientServiceFile,
  UpdatePatientServiceFileFields,
} from '../../../../types/patientServiceFile.ts'
import { formCategories } from '../../../../utils/builtInFields.ts'
import { PatientBuiltInField } from './builtInFields.patient.tsx'
import { CategoryFields } from './categoryFields.patient.tsx'
import {
  buildPatientDefaults,
  buildServiceFileDefaults,
  changedFieldData,
  patientFormOpts,
  patientServiceFileFormOpts,
} from './form.patient.ts'

type PatientParam = {
  patient?: Patient
  // Onglet ouvert, choisi dans le sommaire du panneau ; absent ou disparu = le premier.
  categorie?: string
  onCategorie?: (id: string) => void
}

const Section = ({
  show,
  children,
}: {
  show: boolean
  children: React.ReactNode
}) => (
  <div className={`flex-col gap-4 ${show ? 'flex' : 'hidden'}`}>{children}</div>
)

export default function EditPatient({
  patient,
  categorie,
  onCategorie = () => undefined,
}: PatientParam) {
  const { updatePatient } = usePatientMutations()
  const { updatePatientServiceFile } = usePatientServiceFileMutations()

  const {
    serviceFile,
    isPending: isServiceFilePending,
    isError: isServiceFileError,
  } = usePatientServiceFileQuery(patient?.id ?? '')
  const { fields, isPending: isFieldsPending } = useServiceFieldsQuery()
  const { categories, isPending: isCategoriesPending } =
    useServiceFieldCategoriesQuery()
  const canReadClinical = useCan('clinical:read')
  const canWrite = useCan('patient:write')
  // Une catégorie supprimée, ou sans date, champ natif ni champ visible, n'a pas d'onglet ; tri par `order` car les fixtures de test ne le sont pas forcément.
  const shownCategories = formCategories(categories, fields, canReadClinical)
  // Un onglet choisi peut disparaître après une relecture : repli sur le premier plutôt qu'un écran vide.
  const selected = shownCategories.some((c) => c.id === categorie)
    ? categorie
    : shownCategories[0]?.id

  // Sous-dossier absent (normal) ou en échec : ses blocs restent démontés et ne sont jamais soumis,
  // sinon seize défauts vides partiraient au back (voir `form.patient.ts`).
  const serviceFileReady =
    !isServiceFilePending &&
    !isServiceFileError &&
    !isFieldsPending &&
    !isCategoriesPending

  // Référence figée : `useForm` recopie `defaultValues` à chaque rendu, et une relecture ferait dériver
  // `isDefaultValue` jusqu'à marquer comme changés des champs non touchés. Ne bouge qu'à la lecture
  // initiale et après un enregistrement réussi.
  const [serviceFileSnapshot, setServiceFileSnapshot] =
    useState<PatientServiceFile | null>(null)
  const hasHydratedServiceFile = useRef(false)

  useEffect(() => {
    if (
      hasHydratedServiceFile.current ||
      isServiceFilePending ||
      isFieldsPending
    ) {
      return
    }
    hasHydratedServiceFile.current = true
    setServiceFileSnapshot(serviceFile ?? null)
  }, [isServiceFilePending, isFieldsPending, serviceFile])

  // Même figeage côté patient, pour `reset()` : ce corps part toujours complet.
  const [patientSnapshot] = useState<Patient | undefined>(patient)

  const patientForm = useAppForm({
    ...patientFormOpts,
    defaultValues: buildPatientDefaults(patientSnapshot),
    onSubmit: ({ value, formApi }) => {
      if (!patient?.id) {
        return
      }

      // N'écrire que si un champ a changé, sans quoi on écraserait une modification concurrente.
      // Le corps reste complet : la route patient n'accepte pas de charge partielle.
      const changedFields = (
        Object.keys(value) as (keyof typeof value)[]
      ).filter((field) => formApi.getFieldMeta(field)?.isDefaultValue === false)

      if (changedFields.length === 0) {
        return
      }

      const updatePatientData = {
        id: patient.id,
        ...value,
      } satisfies UpdatePatientParams

      updatePatient.mutate(updatePatientData, {
        onSuccess: (response) => {
          // Referme la barre et resynchronise valeurs et défauts, pour que le prochain
          // enregistrement compare à nouveau à ce que le serveur vient de confirmer.
          formApi.reset(buildPatientDefaults(response))
        },
      })
    },
  })

  const serviceFileForm = useAppForm({
    ...patientServiceFileFormOpts,
    defaultValues: buildServiceFileDefaults(serviceFileSnapshot, fields),
    onSubmit: ({ value, formApi }) => {
      if (!patient?.id || !serviceFileReady) {
        return
      }

      // Seuls les champs modifiés partent. `isDefaultValue` plutôt que `isDirty`, qui ne redevient jamais faux.
      const changedFields = (
        Object.keys(value) as (keyof typeof value)[]
      ).filter(
        (field) =>
          field !== 'fields' &&
          formApi.getFieldMeta(field)?.isDefaultValue === false,
      )

      const changedBody = Object.fromEntries(
        // Un champ vidé part à null : '' n'est pas une date pour le serveur.
        changedFields.map((field) => [field, value[field] || null]),
      ) as UpdatePatientServiceFileFields

      Object.assign(
        changedBody,
        changedFieldData(
          fields,
          value.fields,
          formApi.options.defaultValues?.fields ?? {},
          (key) => formApi.getFieldMeta(`fields.${key}`) !== undefined,
        ),
      )

      if (Object.keys(changedBody).length === 0) {
        return
      }

      updatePatientServiceFile.mutate(
        {
          patientID: patient.id,
          ...changedBody,
        },
        {
          onSuccess: (response) => {
            // Même correctif que côté patient : referme la barre, et surtout avance
            // `serviceFileSnapshot` à ce que le serveur vient de confirmer — jamais à ce
            // qu'une relecture en arrière-plan pourrait rapporter entre-temps.
            setServiceFileSnapshot(response)
            formApi.reset(buildServiceFileDefaults(response, fields))
          },
        },
      )
    },
  })

  const isSaving = updatePatient.isPending || updatePatientServiceFile.isPending

  // Deux écritures indépendantes, chacune avec son toast. `handleSubmit` de `useForm` ne rend pas sa
  // promesse : les `await` ne séquencent rien, les deux partent en parallèle, sans conséquence.
  const handleSave = async () => {
    await patientForm.handleSubmit()
    if (serviceFileReady) {
      await serviceFileForm.handleSubmit()
      await montrerChampObligatoireVide()
    }
  }

  // Un champ obligatoire vide bloque l'enregistrement : on ouvre son onglet, il peut être caché.
  const montrerChampObligatoireVide = async () => {
    await serviceFileForm.validateAllFields('submit')
    const enErreur = fields.find(
      (f) =>
        f.required &&
        (serviceFileForm.getFieldMeta(`fields.${f.key}`)?.errors.length ?? 0) >
          0,
    )
    if (enErreur) {
      onCategorie(enErreur.categoryId)
    }
  }

  // Un seul `<form>` natif pour tout l'écran, pour qu'Entrée déclenche les deux écritures.
  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (canWrite) {
      void handleSave()
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleFormSubmit}>
      {(isFieldsPending || isCategoriesPending) && <SqueletteLignes />}

      {/* Sans patient:write, tous les champs sont figés (fieldset natif). */}
      <fieldset disabled={!canWrite} className="contents">
        {shownCategories.map((category) => (
          <Section key={category.id} show={selected === category.id}>
            <CategoryFields
              form={serviceFileForm}
              category={category}
              fields={fields}
              serviceFileReady={serviceFileReady}
              renderPatientField={(key) => (
                <PatientBuiltInField form={patientForm} fieldKey={key} />
              )}
              note={
                // `followedElsewhere` vient de `patient` (même lecture que l'écran), jamais de `patientFormOpts`.
                category.builtIn === 'profile' &&
                patient?.followedElsewhere === true && (
                  <p className="text-xs text-text-sidebar">
                    Suivi existant dans un autre service de l'établissement.
                  </p>
                )
              }
            />
          </Section>
        ))}
      </fieldset>

      <patientForm.Subscribe selector={(state) => state.isDirty}>
        {(isPatientDirty) => (
          <serviceFileForm.Subscribe selector={(state) => state.isDirty}>
            {(isServiceFileDirty) => (
              <FixedBar
                open={canWrite && (isPatientDirty || isServiceFileDirty)}
                leftSlot={
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                }
                title="Modifications non sauvegardées"
                subtitle="Pensez à sauvegarder avant de changer d'onglet"
              >
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <Save size={16} />
                  )}
                  Sauvegarder
                </Button>
              </FixedBar>
            )}
          </serviceFileForm.Subscribe>
        )}
      </patientForm.Subscribe>
    </form>
  )
}
