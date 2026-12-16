import { Card } from '@etepea/ui/card'
import { EtatVide } from '@etepea/ui/etatVide'
import { Tag } from '@etepea/ui/tag'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronRight, FileText } from 'lucide-react'

import { BASE, type PatientDocument, request } from '../api'
import { realDate } from '../dates'
import { Ecran, ErrorText, Loading } from '../ui'
import { DOCUMENTS_KEY, useDocuments } from './Home'

const fileUrl = (d: PatientDocument) =>
  `${BASE}/documents/${encodeURIComponent(d.serviceId)}/${encodeURIComponent(d.id)}/file`

export const Documents = () => {
  const queryClient = useQueryClient()
  const documents = useDocuments()

  // Onglet ouvert pendant le clic (sinon bloqué sur iPhone), rempli une fois le jeton rafraîchi.
  const open = async (d: PatientDocument) => {
    const tab = window.open('', '_blank')
    await request('/me').catch(() => null)
    if (tab) {
      tab.location.href = fileUrl(d)
    } else {
      window.location.href = fileUrl(d)
    }
    queryClient.invalidateQueries({ queryKey: DOCUMENTS_KEY })
  }

  return (
    <Ecran titre="Mes documents">
      {documents.isPending && <Loading />}
      <ErrorText error={documents.error} />
      {documents.data?.length === 0 && (
        <Card>
          <EtatVide icone={FileText}>
            Votre équipe n'a partagé aucun document pour le moment.
          </EtatVide>
        </Card>
      )}
      <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-2">
        {documents.data?.map((d) => (
          <li key={`${d.serviceId}-${d.id}`}>
            <button
              className="flex w-full cursor-pointer items-center gap-4 rounded-xl border border-border bg-white p-4 text-left transition-colors hover:border-primary/40 active:bg-muted md:p-5"
              onClick={() => open(d)}
              type="button"
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FileText aria-hidden className="size-5 confort:size-6" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{d.title}</span>
                <span className="text-[13px] confort:text-[15px] text-text-light">
                  Partagé le {realDate(d.sharedAt)}
                </span>
              </span>
              {!d.readAt && <Tag ton="info">Nouveau</Tag>}
              <ChevronRight aria-hidden className="size-5 text-text-light" />
            </button>
          </li>
        ))}
      </ul>
    </Ecran>
  )
}
