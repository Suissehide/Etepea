import { Button } from '@etepea/ui/button'
import { PopupTeteIcone } from '@etepea/ui/pastilleIcone'
import { Popup, PopupContent, PopupFooter } from '@etepea/ui/popup'
import {
  CalendarDays,
  ChartColumn,
  FilePen,
  FileText,
  Info,
  type LucideIcon,
  Send,
  TriangleAlert,
  Users,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { estBrouillon } from '../../../libs/brouillon.ts'
import { usePathwayQueries } from '../../../queries/usePathway.ts'
import { usePathwayTemplateMutations } from '../../../queries/usePathwayTemplate.ts'
import type { PathwayTemplate } from '../../../types/pathwayTemplate.ts'

const APRES_PUBLICATION: [LucideIcon, string, string][] = [
  [
    CalendarDays,
    'Dashboard et Agenda',
    "ses créneaux s'affichent pour toute l'équipe",
  ],
  [
    Users,
    'Patients',
    'on peut y inscrire des patients, il apparaît dans les filtres',
  ],
  [ChartColumn, 'Suivi', 'il apparaît dans le suivi mensuel des parcours'],
  [
    FileText,
    'Documents patient',
    'ses séances entrent dans le programme PDF et l’export du planning',
  ],
]

const nombre = (n: number, un: string, plusieurs: string) =>
  `${n} ${n > 1 ? plusieurs : un}`

/**
 * Publier un parcours en brouillon, ou repasser un parcours publié en
 * brouillon. L'état porte sur le parcours théorique : ses parcours placés le
 * suivent.
 */
export function EtatParcoursForm({
  template,
  open,
  setOpen,
}: {
  template: Pick<PathwayTemplate, 'id' | 'name' | 'draft'> | null | undefined
  open: boolean
  setOpen: (open: boolean) => void
}) {
  const { pathways } = usePathwayQueries({ brouillons: true })
  const { setPathwayTemplateDraft } = usePathwayTemplateMutations()
  // Figé à l'ouverture : le refetch qui suit le changement d'état arrive avant la fermeture.
  const [publier, setPublier] = useState(() => estBrouillon(template))
  const [ouvert, setOuvert] = useState(open)
  if (open !== ouvert) {
    setOuvert(open)
    if (open) {
      setPublier(estBrouillon(template))
    }
  }

  const { places, creneaux } = useMemo(() => {
    const duParcours = (pathways ?? []).filter(
      (pathway) =>
        (pathway.template?.id ?? pathway.pathwayTemplateID) === template?.id,
    )
    return {
      places: duParcours.length,
      creneaux: duParcours.reduce((n, p) => n + (p.slots?.length ?? 0), 0),
    }
  }, [pathways, template?.id])

  if (!template) {
    return null
  }

  const confirmer = () =>
    setPathwayTemplateDraft.mutate(
      { id: template.id, draft: !publier },
      { onSuccess: () => setOpen(false) },
    )

  return (
    <Popup modal open={open} onOpenChange={setOpen}>
      <PopupContent className="w-[500px] rounded-xl">
        <PopupTeteIcone
          icone={publier ? Send : FilePen}
          titre={
            publier
              ? `Publier « ${template.name} » ?`
              : `Repasser « ${template.name} » en brouillon ?`
          }
          description={`${nombre(places, 'parcours placé', 'parcours placés')} · ${nombre(creneaux, 'créneau', 'créneaux')}`}
        />

        <div className="flex flex-col gap-1 px-5 py-4">
          {publier ? (
            <>
              <p className="mb-1 text-sm text-text-dark">
                Une fois publié, il apparaît partout :
              </p>
              {APRES_PUBLICATION.map(([Icone, titre, texte]) => (
                <div
                  key={titre}
                  className="flex items-start gap-2.5 border-t border-border py-2"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-primary">
                    <Icone className="size-4" />
                  </span>
                  <span className="text-sm">
                    <b className="font-semibold">{titre}</b>
                    <br />
                    <span className="text-text-light">{texte}</span>
                  </span>
                </div>
              ))}
              <p className="mt-2 flex items-start gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs leading-snug text-text-dark">
                <Info className="mt-px size-4 shrink-0 text-text-light" />
                Vous pourrez le repasser en brouillon : il sera de nouveau
                masqué partout sauf dans Planning, avec tous ses parcours
                placés.
              </p>
            </>
          ) : (
            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm leading-snug text-amber-900">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <span>
                {places > 1 &&
                  `Ses ${places} parcours placés seront masqués dans l'app soignant, sauf dans Planning (dashboard, agenda, suivi…).`}
                {places === 1 &&
                  "Son parcours placé sera masqué dans l'app soignant, sauf dans Planning (dashboard, agenda, suivi…)."}
                {places === 0 &&
                  "Il sera masqué dans l'app soignant, sauf dans Planning."}{' '}
                Les patients déjà inscrits continueront de voir leurs
                rendez-vous dans leur espace.
              </span>
            </p>
          )}
        </div>

        <PopupFooter className="px-5 py-3.5">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Annuler
          </Button>
          <Button
            variant={publier ? 'default' : 'outline'}
            onClick={confirmer}
            isLoading={setPathwayTemplateDraft.isPending}
          >
            {publier ? (
              <Send className="size-4" />
            ) : (
              <FilePen className="size-4" />
            )}
            {publier ? 'Publier' : 'Repasser en brouillon'}
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}
