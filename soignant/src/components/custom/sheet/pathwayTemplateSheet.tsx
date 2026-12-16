import { Button } from '@etepea/ui/button'
import { hexToRGBA } from '@etepea/ui/color'
import { FieldInfo } from '@etepea/ui/fieldInfo'
import { Label } from '@etepea/ui/label'
import { MultiSelect } from '@etepea/ui/select'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@etepea/ui/sheet'
import { TagInput } from '@etepea/ui/tagInput'
import dayjs from 'dayjs'
import {
  ChevronDown,
  Copy,
  FileDown,
  FilePen,
  Loader2Icon,
  Route,
  Send,
  Trash2,
} from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useEffect, useMemo, useState } from 'react'

import { useAppForm } from '../../../hooks/formConfig.tsx'
import { estBrouillon } from '../../../libs/brouillon.ts'
import {
  usePathwayTemplateByIDQuery,
  usePathwayTemplateMutations,
  usePathwayTemplateQueries,
} from '../../../queries/usePathwayTemplate.ts'
import type {
  PathwayTemplate,
  UpdatePathwayTemplateParams,
} from '../../../types/pathwayTemplate.ts'
import { EtiquetteEtatParcours } from '../brouillon.tsx'
import { PathwayEnrollmentSettings } from '../form/pathwayEnrollmentSettings.tsx'
import { ConfirmDeleteForm } from '../popup/confirmDeleteForm.tsx'
import { EtatParcoursForm } from '../popup/etatParcoursForm.tsx'

interface PathwayTemplateSheetProps {
  open: boolean
  setOpen: (openPathwayTemplateId: string) => void
  pathwayTemplateID: string
}

export default function PathwayTemplateSheet({
  open,
  setOpen,
  pathwayTemplateID,
}: PathwayTemplateSheetProps) {
  const { pathwayTemplate, isPending } =
    usePathwayTemplateByIDQuery(pathwayTemplateID)
  const {
    updatePathwayTemplate,
    deletePathwayTemplate,
    duplicatePathwayTemplate,
    exportProgramme,
  } = usePathwayTemplateMutations()
  const { pathwayTemplates } = usePathwayTemplateQueries({ brouillons: true })

  const [secondaryTags, setSecondaryTags] = useState<string[]>([])
  const [prerequisiteIDs, setPrerequisiteIDs] = useState<string[]>([])

  const mainTagSuggestions = useMemo(
    () => [...new Set((pathwayTemplates ?? []).map((t) => t.mainTag))].sort(),
    [pathwayTemplates],
  )
  const secondaryTagSuggestions = useMemo(
    () =>
      [
        ...new Set(
          (pathwayTemplates ?? []).flatMap((t) => t.secondaryTags ?? []),
        ),
      ].sort(),
    [pathwayTemplates],
  )

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [etatOpen, setEtatOpen] = useState(false)

  const form = useAppForm({
    defaultValues: {
      name: '',
      color: '',
      mainTag: '',
      transmissionNotesRequired: false,
      firstAppointmentOnly: false,
      optional: false,
    },
    onSubmit: ({ value }) => {
      if (!pathwayTemplate?.id) {
        return
      }

      const updatedPathwayTemplateData: UpdatePathwayTemplateParams = {
        id: pathwayTemplate.id,
        name: value.name,
        color: value.color,
        mainTag: value.mainTag.trim(),
        secondaryTags,
        prerequisiteIDs,
        transmissionNotesRequired: value.transmissionNotesRequired,
        firstAppointmentOnly: value.firstAppointmentOnly,
        optional: value.optional,
      }

      updatePathwayTemplate.mutate(updatedPathwayTemplateData)
      setOpen('')
    },
  })

  const handleDelete = () => {
    if (pathwayTemplate) {
      deletePathwayTemplate.mutate(pathwayTemplate.id)
      setOpen('')
    }
  }

  const { reset } = form

  useEffect(() => {
    if (!pathwayTemplate || !open) {
      return
    }

    reset(
      {
        name: pathwayTemplate.name ?? '',
        color: pathwayTemplate.color ?? '',
        mainTag: pathwayTemplate.mainTag ?? '',
        transmissionNotesRequired:
          pathwayTemplate.transmissionNotesRequired ?? false,
        firstAppointmentOnly: pathwayTemplate.firstAppointmentOnly ?? false,
        optional: pathwayTemplate.optional ?? false,
      },
      { keepDefaultValues: true },
    )
    setSecondaryTags(pathwayTemplate.secondaryTags ?? [])
    setPrerequisiteIDs(pathwayTemplate.prerequisiteIDs ?? [])
  }, [pathwayTemplate, open, reset])

  return (
    <Sheet
      open={open}
      onOpenChange={(isOpen) => setOpen(isOpen ? pathwayTemplateID : '')}
    >
      <SheetContent className="flex flex-col h-full">
        <SheetHeader className="flex flex-row justify-between items-center">
          <div className="flex items-center gap-4">
            <div
              className="relative flex justify-center items-center w-9.5 h-9.5 rounded-md"
              style={{
                backgroundColor: hexToRGBA(
                  pathwayTemplate?.color ?? '#2563eb',
                  0.15,
                ),
              }}
            >
              <Route
                className="w-5 h-5"
                style={{ color: pathwayTemplate?.color ?? '#2563eb' }}
              />
            </div>
            <div>
              <SheetTitle className="mb-[-4px]">
                Modifier le parcours
              </SheetTitle>
              <div className="text-sm text-text-light">
                {pathwayTemplate?.name}
              </div>
            </div>
          </div>
        </SheetHeader>

        <div className="flex-1 flex flex-col min-h-0">
          {isPending ? (
            <div className="flex-1 flex justify-center items-center">
              <Loader2Icon className="size-10 animate-spin text-foreground" />
            </div>
          ) : (
            <>
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  await form.handleSubmit()
                }}
                className="w-full flex-1 flex flex-col min-h-0 overflow-y-auto gap-4 px-4 py-4"
              >
                {pathwayTemplate && (
                  <EtatDuParcours
                    template={pathwayTemplate}
                    onChanger={() => setEtatOpen(true)}
                  />
                )}

                <form.AppField
                  name="name"
                  validators={{
                    onSubmit: ({ value }) =>
                      value ? undefined : 'Le nom est nécessaire',
                  }}
                >
                  {(field) => <field.Input label="Nom du parcours" />}
                </form.AppField>

                <form.AppField name="color">
                  {(field) => <field.ColorPicker label="Couleur" />}
                </form.AppField>

                <form.AppField
                  name="mainTag"
                  validators={{
                    onSubmit: ({ value }) =>
                      value.trim()
                        ? undefined
                        : 'Le tag principal est nécessaire',
                  }}
                >
                  {(field) => (
                    <div className="flex flex-col gap-1">
                      <Label>Tag principal</Label>
                      <TagInput
                        value={field.state.value ? [field.state.value] : []}
                        onChange={(tags) => field.handleChange(tags[0] ?? '')}
                        suggestions={mainTagSuggestions}
                        maxTags={1}
                        placeholder="Affiché sur la liste des patients..."
                      />
                      <FieldInfo field={field} />
                    </div>
                  )}
                </form.AppField>

                <div className="flex flex-col gap-1">
                  <Label>Tags secondaires</Label>
                  <TagInput
                    value={secondaryTags}
                    onChange={setSecondaryTags}
                    suggestions={secondaryTagSuggestions}
                    placeholder="Affichés sur le planning..."
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <Label>Dépend des parcours</Label>
                  <MultiSelect
                    options={(pathwayTemplates ?? [])
                      .filter((t) => t.id !== pathwayTemplate?.id)
                      .map((t) => ({
                        value: t.id,
                        label: t.name,
                        color: t.color,
                      }))}
                    value={prerequisiteIDs}
                    onChange={setPrerequisiteIDs}
                    placeholder="Aucun : le parcours peut commencer à tout moment"
                  />
                  <p className="text-xs text-text-light">
                    Le patient doit avoir terminé tous les RDV de ces parcours
                    avant de commencer celui-ci.
                  </p>
                </div>

                <PathwayEnrollmentSettings form={form} />
              </form>

              <div className="w-full border-t border-border-dark"></div>

              <div className="px-4 py-4 flex justify-between gap-4 shrink-0">
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <Button variant="outline">
                      Actions
                      <ChevronDown className="w-4 h-4" />
                    </Button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      className="min-w-[160px] bg-primary-foreground rounded shadow-md border border-border p-1 z-[200]"
                      align="start"
                      side="top"
                      sideOffset={5}
                      collisionPadding={8}
                    >
                      <DropdownMenu.Item
                        onSelect={() =>
                          duplicatePathwayTemplate.mutate(pathwayTemplateID, {
                            onSuccess: (copy) => setOpen(copy.id),
                          })
                        }
                        className="flex items-center gap-2 px-3 py-2 rounded cursor-pointer outline-none data-[highlighted]:bg-primary/20 text-sm select-none"
                      >
                        <Copy size={14} />
                        Dupliquer
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        onSelect={() =>
                          exportProgramme.mutate(pathwayTemplateID)
                        }
                        className="flex items-center gap-2 px-3 py-2 rounded cursor-pointer outline-none data-[highlighted]:bg-primary/20 text-sm select-none"
                      >
                        <FileDown size={14} />
                        Exporter le modèle
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        onSelect={() => setShowDeleteConfirm(true)}
                        className="flex items-center gap-2 px-3 py-2 rounded cursor-pointer outline-none data-[highlighted]:bg-destructive/20 text-sm text-destructive select-none"
                      >
                        <Trash2 size={14} />
                        Supprimer
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
                <div className="flex gap-4">
                  <Button
                    variant="default"
                    onClick={() => form.handleSubmit()}
                    isLoading={updatePathwayTemplate.isPending}
                  >
                    Mettre à jour
                  </Button>
                  <Button variant="outline" onClick={() => setOpen('')}>
                    Annuler
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </SheetContent>
      <EtatParcoursForm
        template={pathwayTemplate}
        open={etatOpen}
        setOpen={setEtatOpen}
      />
      <ConfirmDeleteForm
        open={showDeleteConfirm}
        setOpen={setShowDeleteConfirm}
        onConfirm={() => {
          handleDelete()
          setShowDeleteConfirm(false)
        }}
        loading={deletePathwayTemplate.isPending}
        title="Supprimer le modèle de parcours"
        description="Voulez-vous vraiment supprimer ce modèle de parcours ? Cette action est irréversible."
      />
    </Sheet>
  )
}

// Brouillon (Planning seulement) ou publié, avec le bouton qui change d'état.
function EtatDuParcours({
  template,
  onChanger,
}: {
  template: PathwayTemplate
  onChanger: () => void
}) {
  const brouillon = estBrouillon(template)
  const publication = template.publishedAt
    ? `Publié le ${dayjs(template.publishedAt).format('DD/MM/YYYY')}. `
    : ''
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-border px-3.5 py-3">
      <div className="flex items-center gap-2">
        <span className="flex-1 text-sm font-semibold">État</span>
        <EtiquetteEtatParcours brouillon={brouillon} />
      </div>
      <p className="text-[13px] text-text-light">
        {brouillon
          ? 'Visible seulement dans Planning, avec ses parcours placés.'
          : `${publication}Visible dans tout Etepea.`}
      </p>
      <Button
        type="button"
        size="sm"
        variant={brouillon ? 'default' : 'outline'}
        className="self-start"
        onClick={onChanger}
      >
        {brouillon ? (
          <Send className="size-4" />
        ) : (
          <FilePen className="size-4" />
        )}
        {brouillon ? 'Publier' : 'Repasser en brouillon'}
      </Button>
    </div>
  )
}
