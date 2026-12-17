import { Button } from '@etepea/ui/button'
import { Select } from '@etepea/ui/select'
import { ArrowLeft } from 'lucide-react'
import type { ComponentProps } from 'react'

import type { PdfPage } from '../../../../types/pdfDesign.ts'
import ColonnePages from './colonne-pages.tsx'
import { ListeDesCalques } from './inspecteur.tsx'

// Le panneau de gauche pendant l'edition : le retour, les autres documents, les pages et
// les calques de la page courante, a la place du sommaire des Reglages.
export default function PanneauDuDocument({
  libelleRetour,
  onRetour,
  documents,
  documentId,
  onOuvrir,
  colonne,
  pageCourante,
  selection,
  groupe,
  onChoisirElement,
}: {
  libelleRetour: string
  onRetour: () => void
  documents?: { id: string; name: string }[]
  documentId?: string
  onOuvrir?: (id: string) => void
  // `null` tant que le design n'est pas arrive : rien ne se manipule sur un contenu vide.
  colonne: ComponentProps<typeof ColonnePages> | null
  pageCourante: PdfPage | null
  selection: string | null
  // Plusieurs elements choisis (Maj+clic) ; vide sinon.
  groupe: string[]
  onChoisirElement: (id: string) => void
}) {
  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <Button
        variant="ghost"
        onClick={onRetour}
        className="self-start -ml-1 text-text-light"
      >
        <ArrowLeft className="w-4 h-4" />
        {libelleRetour}
      </Button>

      {documents && documents.length > 1 && onOuvrir && (
        <Select
          aria-label="Changer de document"
          options={documents.map((d) => ({ value: d.id, label: d.name }))}
          value={documentId}
          clearable={false}
          searchable={documents.length > 8}
          onValueChange={(id) => id && id !== documentId && onOuvrir(id)}
        />
      )}

      {colonne && (
        <>
          <div className="flex-[3] min-h-0 flex flex-col">
            <ColonnePages {...colonne} />
          </div>
          {pageCourante?.kind === 'canvas' && (
            <div className="flex-[2] min-h-0 flex flex-col gap-1.5 pt-3 border-t border-border">
              <span className="px-1 text-[13px] font-semibold text-text-dark">
                Calques
              </span>
              <div className="min-h-0 overflow-y-auto">
                <ListeDesCalques
                  elements={pageCourante.elements}
                  selection={
                    groupe.length > 0 || !selection ? groupe : [selection]
                  }
                  onChoisirElement={onChoisirElement}
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
