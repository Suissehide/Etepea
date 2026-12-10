import { RefreshCw, X } from 'lucide-react'

import { useAppForm } from '../../../hooks/formConfig.tsx'
import { usePathwayMutations } from '../../../queries/usePathway.ts'
import type { PathwayTemplate } from '../../../types/pathwayTemplate.ts'
import type { TimeOfDay } from '../../../types/patient.ts'
import { Button } from '../../ui/button.tsx'
import {
  Popup,
  PopupBody,
  PopupContent,
  PopupFooter,
  PopupHeader,
  PopupTitle,
} from '../../ui/popup.tsx'

interface RegeneratePathwaysFormProps {
  open: boolean
  setOpen: (open: boolean) => void
  templates: PathwayTemplate[]
}

type Mode = 'apparence' | 'complet'

const MODES = [
  { value: 'apparence', label: 'Titre et couleur seulement' },
  { value: 'complet', label: 'Tout régénérer' },
]

const JOURS = [
  { value: '1', label: 'Lundi' },
  { value: '2', label: 'Mardi' },
  { value: '3', label: 'Mercredi' },
  { value: '4', label: 'Jeudi' },
  { value: '5', label: 'Vendredi' },
]

const MOMENTS = [
  { value: 'ALL_DAY', label: 'Journée complète' },
  { value: 'MORNING', label: 'Matin' },
  { value: 'AFTERNOON', label: 'Après-midi' },
]

const EXPLICATIONS: Record<Mode, string> = {
  apparence:
    "À partir de la date choisie, les créneaux déjà placés reprennent la thématique, la description et la couleur de leur étape dans le modèle. Rien n'est supprimé, déplacé, recréé ni déverrouillé. La thématique d'un créneau qui a déjà des rendez-vous ne change pas.",
  complet:
    'À partir de la date choisie, les créneaux vides des parcours de ces modèles, y compris ceux déjà commencés, seront régénérés selon le modèle théorique actuel. Les créneaux supprimés ou déplacés reviennent à leur place et perdent leur verrou. Les créneaux ayant déjà des rendez-vous, ceux antérieurs à la date et ceux hors des jours choisis sont conservés.',
}

export function RegeneratePathwaysForm({
  open,
  setOpen,
  templates,
}: RegeneratePathwaysFormProps) {
  const { regeneratePathways, refreshPathwaysAppearance } =
    usePathwayMutations()

  const options = templates.map((template) => ({
    value: template.id,
    label: template.name,
    color: template.color,
  }))

  const form = useAppForm({
    defaultValues: {
      templateIDs: [] as string[],
      fromDate: '',
      mode: 'apparence' as Mode,
      jours: [] as string[],
      moment: 'ALL_DAY' as TimeOfDay,
    },
    onSubmit: ({ value }) => {
      if (value.templateIDs.length === 0 || !value.fromDate) {
        return
      }
      const params = {
        pathwayTemplateIDs: value.templateIDs,
        fromDate: value.fromDate,
      }
      const options = {
        onSuccess: () => {
          setOpen(false)
          form.reset()
        },
      }
      if (value.mode === 'apparence') {
        refreshPathwaysAppearance.mutate(params, options)
        return
      }
      regeneratePathways.mutate(
        {
          ...params,
          weekdays:
            value.jours.length > 0 ? value.jours.map(Number) : undefined,
          timeOfDay: value.moment,
        },
        options,
      )
    },
  })

  const enCours =
    regeneratePathways.isPending || refreshPathwaysAppearance.isPending

  return (
    <Popup modal open={open} onOpenChange={setOpen}>
      <PopupContent>
        <PopupHeader>
          <PopupTitle className="font-bold text-xl">
            Mettre à jour les parcours instanciés
          </PopupTitle>
        </PopupHeader>

        <PopupBody>
          <div className="flex flex-col gap-4 max-w-md">
            <form.AppField name="mode">
              {(field) => (
                <field.Select
                  label="Ce qui est mis à jour"
                  options={MODES}
                  clearable={false}
                />
              )}
            </form.AppField>

            <form.Subscribe selector={(state) => state.values.mode}>
              {(mode) => (
                <p className="text-sm text-text-light">
                  {EXPLICATIONS[mode] ?? EXPLICATIONS.apparence}
                </p>
              )}
            </form.Subscribe>

            <form.AppField name="templateIDs">
              {(field) => (
                <field.MultiSelect
                  label="Modèles de parcours"
                  options={options}
                  placeholder="Choisir des modèles..."
                />
              )}
            </form.AppField>

            <form.AppField name="fromDate">
              {(field) => <field.DatePicker label="À partir du" />}
            </form.AppField>

            <form.Subscribe selector={(state) => state.values.mode}>
              {(mode) =>
                mode === 'complet' && (
                  <>
                    <form.AppField name="jours">
                      {(field) => (
                        <field.MultiSelect
                          label="Jours"
                          options={JOURS}
                          placeholder="Tous les jours"
                        />
                      )}
                    </form.AppField>
                    <form.AppField name="moment">
                      {(field) => (
                        <field.Select
                          label="Moment"
                          options={MOMENTS}
                          clearable={false}
                        />
                      )}
                    </form.AppField>
                  </>
                )
              }
            </form.Subscribe>
          </div>
        </PopupBody>

        <PopupFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            <X className="w-4 h-4" />
            Annuler
          </Button>
          <form.Subscribe
            selector={(state) => ({
              templateIDs: state.values.templateIDs,
              fromDate: state.values.fromDate,
            })}
          >
            {({ templateIDs, fromDate }) => (
              <Button
                variant="default"
                onClick={() => form.handleSubmit()}
                disabled={templateIDs.length === 0 || !fromDate || enCours}
              >
                <RefreshCw className="w-4 h-4" />
                Appliquer
              </Button>
            )}
          </form.Subscribe>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}
