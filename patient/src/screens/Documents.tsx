import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText } from 'lucide-react'

import { BASE, json, type PatientDocument, request } from '../api'
import { realDate } from '../dates'
import { Card, ErrorText, Loading, Page } from '../ui'

const DOCUMENTS_KEY = ['documents']

const fileUrl = (d: PatientDocument) =>
  `${BASE}/documents/${encodeURIComponent(d.serviceId)}/${encodeURIComponent(d.id)}/file`

export const Documents = () => {
  const queryClient = useQueryClient()
  const documents = useQuery({
    queryKey: DOCUMENTS_KEY,
    queryFn: () => json<PatientDocument[]>('/documents'),
  })

  // Onglet ouvert pendant le clic (sinon bloqué sur iPhone), rempli une fois le jeton rafraîchi.
  const open = async (d: PatientDocument) => {
    const tab = window.open('', '_blank')
    await request('/me').catch(() => null)
    if (tab) tab.location.href = fileUrl(d)
    else window.location.href = fileUrl(d)
    queryClient.invalidateQueries({ queryKey: DOCUMENTS_KEY })
  }

  return (
    <Page title="Mes documents">
      {documents.isPending && <Loading />}
      <ErrorText error={documents.error} />
      {documents.data?.length === 0 && (
        <Card>Votre équipe n'a partagé aucun document pour le moment.</Card>
      )}
      <ul className="flex flex-col gap-3">
        {documents.data?.map((d) => (
          <li key={`${d.serviceId}-${d.id}`}>
            <button
              className="flex w-full items-center gap-4 rounded-2xl border border-border bg-white p-5 text-left active:bg-muted"
              onClick={() => open(d)}
              type="button"
            >
              <FileText
                aria-hidden
                className="shrink-0 text-primary"
                size={32}
              />
              <span className="flex flex-1 flex-col">
                <span className="font-semibold text-lg">{d.title}</span>
                <span className="text-muted-foreground">
                  Partagé le {realDate(d.sharedAt)}
                </span>
              </span>
              {!d.readAt && (
                <span className="rounded-full bg-primary px-3 py-1 text-sm text-white">
                  Nouveau
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </Page>
  )
}
