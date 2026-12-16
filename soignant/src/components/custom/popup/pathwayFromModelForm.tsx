import { Button } from '@etepea/ui/button'
import {
  Popup,
  PopupBody,
  PopupContent,
  PopupDescription,
  PopupHeader,
  PopupTitle,
  PopupTrigger,
} from '@etepea/ui/popup'
import { useQuery } from '@tanstack/react-query'
import { FileUp, Loader2Icon } from 'lucide-react'
import type React from 'react'
import { useRef, useState } from 'react'

import { PathwayTemplateApi } from '../../../api/pathwayTemplate.api.ts'
import { PATHWAY_TEMPLATE } from '../../../constants/process.constant.ts'
import { usePathwayTemplateMutations } from '../../../queries/usePathwayTemplate.ts'
import type { ProgrammeType } from '../../../types/programmeType.ts'

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

// « 2 parcours, 80 étapes sur 6 semaines, 14 thématiques »
export const contenuDuProgramme = (p: ProgrammeType) => {
  const etapes = p.parcours.flatMap((x) => x.etapes)
  const semaines =
    Math.floor(Math.max(0, ...etapes.map((e) => e.offsetDays)) / 7) + 1
  return [
    `${p.parcours.length} parcours`,
    `${pluriel(etapes.length, 'étape')} sur ${pluriel(semaines, 'semaine')}`,
    pluriel(p.thematiques.length, 'thématique'),
  ].join(', ')
}

function PathwayFromModelForm({ trigger }: { trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const fichier = useRef<HTMLInputElement>(null)
  const { importProgramme } = usePathwayTemplateMutations()
  const { data: library, isPending } = useQuery({
    queryKey: [PATHWAY_TEMPLATE.LIBRARY],
    queryFn: PathwayTemplateApi.library,
    enabled: open,
    staleTime: Number.POSITIVE_INFINITY,
  })

  const importer = (source: Parameters<typeof importProgramme.mutate>[0]) =>
    importProgramme.mutate(source, { onSuccess: () => setOpen(false) })

  return (
    <Popup modal={true} open={open} onOpenChange={setOpen}>
      <PopupTrigger asChild>{trigger}</PopupTrigger>
      <PopupContent size="lg">
        <PopupHeader>
          <PopupTitle className="font-bold text-xl">
            Créer depuis un modèle
          </PopupTitle>
          <PopupDescription>
            Les parcours sont créés en brouillon avec leurs étapes, leurs
            thématiques et leurs compétences. Votre service garde la main sur sa
            copie : ajoutez ensuite soignants et salles.
          </PopupDescription>
        </PopupHeader>
        <PopupBody className="flex flex-col gap-4">
          {isPending ? (
            <Loader2Icon className="size-8 animate-spin self-center" />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {library?.map((p) => (
                <li
                  key={p.id}
                  className="border border-border rounded-lg p-4 flex flex-col gap-2"
                >
                  <span className="font-medium">{p.name}</span>
                  {p.description && (
                    <p className="text-sm text-text-light">{p.description}</p>
                  )}
                  <p className="text-xs text-text-light">
                    {contenuDuProgramme(p)}. Version {p.version}.
                  </p>
                  <Button
                    size="sm"
                    className="self-start mt-auto"
                    isLoading={
                      importProgramme.isPending &&
                      importProgramme.variables &&
                      'programmeId' in importProgramme.variables &&
                      importProgramme.variables.programmeId === p.id
                    }
                    disabled={importProgramme.isPending}
                    onClick={() => importer({ programmeId: p.id })}
                  >
                    Utiliser ce modèle
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
            <p className="text-sm text-text-light">
              Un fichier exporté depuis un autre service Etepea ?
            </p>
            <input
              accept="application/json,.json"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) {
                  let programme: unknown = null
                  try {
                    programme = JSON.parse(await f.text())
                  } catch {
                    programme = {}
                  }
                  importer({ programme })
                }
              }}
              ref={fichier}
              type="file"
            />
            <Button
              size="sm"
              variant="outline"
              disabled={importProgramme.isPending}
              onClick={() => fichier.current?.click()}
            >
              <FileUp aria-hidden className="size-4" />
              Importer un fichier
            </Button>
          </div>
        </PopupBody>
      </PopupContent>
    </Popup>
  )
}

export default PathwayFromModelForm
