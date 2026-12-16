import { initiales, teinteDe } from '@etepea/ui/pastille'
import {
  Document,
  Page,
  pdf,
  StyleSheet,
  Text,
  View,
} from '@react-pdf/renderer'
import dayjs from 'dayjs'

import type {
  DestinataireCourrier,
  PatientDocument,
} from '../../../../types/courrier.ts'

const BLEU = '#1d4ed8'
const GRIS = '#475569'
const PALE = '#94a3b8'
const GRAS = 'Helvetica-Bold'

// Même en-tête que le bilan éducatif ; l'interligne se pose sur les textes, pas sur la page
// (posé sur la page, il fait disparaître le pied fixe).
const s = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 60,
    paddingHorizontal: 50,
    fontSize: 10.5,
    fontFamily: 'Helvetica',
    color: '#1f2937',
  },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 1.5,
    borderBottomColor: BLEU,
    marginBottom: 22,
  },
  pastille: {
    width: 30,
    height: 30,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  pastilleTexte: { fontFamily: GRAS, fontSize: 11 },
  etab: { fontFamily: GRAS, fontSize: 9.5 },
  petit: { fontSize: 8.5, color: GRIS },
  destinataire: { marginLeft: '52%', marginBottom: 24, lineHeight: 1.4 },
  date: { marginBottom: 16 },
  objet: { marginBottom: 16, lineHeight: 1.4 },
  corps: { lineHeight: 1.5 },
  copie: { marginTop: 18, fontSize: 8.5, color: GRIS, lineHeight: 1.4 },
  pied: {
    position: 'absolute',
    bottom: 24,
    left: 50,
    right: 50,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: PALE,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 6,
  },
})

export type EnteteCourrier = {
  etablissement: string
  service?: string | null
  telephone?: string | null
}

type Props = { document: PatientDocument } & EnteteCourrier

// Destinataire principal : le premier sans copie ; ancien courrier sans liste, le nom enregistré.
export const principalDe = (
  d: Pick<PatientDocument, 'recipients' | 'recipient'>,
): DestinataireCourrier | null =>
  d.recipients?.find((r) => !r.copie) ??
  (d.recipient ? { copie: false, nom: d.recipient } : null)

export const copiesDe = (d: Pick<PatientDocument, 'recipients'>) =>
  (d.recipients ?? []).filter((r) => r.copie)

const decrire = (r: DestinataireCourrier) =>
  [r.nom, r.qualite?.toLowerCase()].filter(Boolean).join(', ')

export function CourrierPDF({
  document,
  etablissement,
  service,
  telephone,
}: Props) {
  const [fond, encre] = teinteDe(etablissement || service || 'E')
  const principal = principalDe(document)
  const copies = copiesDe(document)
  return (
    <Document title={document.title}>
      <Page size="A4" style={s.page}>
        <View style={s.entete}>
          <View style={[s.pastille, { backgroundColor: fond }]}>
            <Text style={[s.pastilleTexte, { color: encre }]}>
              {initiales(etablissement || service || 'E')}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.etab}>{etablissement}</Text>
            <Text style={s.petit}>
              {[service, telephone && `Tél. ${telephone}`]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        </View>

        {principal && (
          <View style={s.destinataire}>
            <Text style={{ fontFamily: GRAS }}>{principal.nom}</Text>
            {principal.qualite && <Text>{principal.qualite}</Text>}
            {principal.adresse && <Text>{principal.adresse}</Text>}
          </View>
        )}

        <Text style={s.date}>
          Le {dayjs(document.createdAt).format('DD/MM/YYYY')}
        </Text>
        <Text style={s.objet}>
          <Text style={{ fontFamily: GRAS }}>Objet : </Text>
          {document.title}
        </Text>
        <Text style={s.corps}>{document.content}</Text>

        {copies.length > 0 && (
          <Text style={s.copie}>Copie : {copies.map(decrire).join(' · ')}</Text>
        )}

        <View fixed style={s.pied}>
          <Text>
            {document.authorName
              ? `Établi par ${document.authorName} le ${dayjs(document.createdAt).format('DD/MM/YYYY')}`
              : ''}
          </Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `Document confidentiel · ${pageNumber} / ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  )
}

export const blobDuCourrier = (props: Props) =>
  pdf(<CourrierPDF {...props} />).toBlob()

export const telechargerCourrier = async (props: Props, fichier: string) => {
  const blob = await blobDuCourrier(props)
  const url = URL.createObjectURL(blob)
  const lien = window.document.createElement('a')
  lien.href = url
  lien.download = fichier
  lien.click()
  URL.revokeObjectURL(url)
}
