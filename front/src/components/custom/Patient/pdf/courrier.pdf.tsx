import {
  Document,
  Page,
  pdf,
  StyleSheet,
  Text,
  View,
} from '@react-pdf/renderer'
import dayjs from 'dayjs'

import type { PatientDocument } from '../../../../types/courrier.ts'

const s = StyleSheet.create({
  page: {
    padding: 50,
    fontSize: 11,
    fontFamily: 'Helvetica',
    lineHeight: 1.5,
    color: '#111827',
  },
  entete: { fontSize: 9, color: '#6b7280', marginBottom: 30 },
  date: { textAlign: 'right', marginBottom: 20 },
})

type Props = { document: PatientDocument; entete: string }

export function CourrierPDF({ document, entete }: Props) {
  return (
    <Document title={document.title}>
      <Page size="A4" style={s.page}>
        <Text style={s.entete}>{entete}</Text>
        <Text style={s.date}>
          Le {dayjs(document.createdAt).format('DD/MM/YYYY')}
        </Text>
        <View>
          <Text>{document.content}</Text>
        </View>
      </Page>
    </Document>
  )
}

export const telechargerCourrier = async (props: Props, fichier: string) => {
  const blob = await pdf(<CourrierPDF {...props} />).toBlob()
  const url = URL.createObjectURL(blob)
  const lien = window.document.createElement('a')
  lien.href = url
  lien.download = fichier
  lien.click()
  URL.revokeObjectURL(url)
}
