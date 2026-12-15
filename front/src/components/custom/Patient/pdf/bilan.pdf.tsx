import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import dayjs from 'dayjs'

import type { Seances } from '../../../../libs/education.ts'
import type {
  AnswerValue,
  DiagnosticEducatif,
  DiagnosticEducatifTemplate,
  DiagnosticQuestion,
} from '../../../../types/diagnosticEducatif.ts'
import {
  type Competence,
  type Education,
  NIVEAU_LABEL,
} from '../../../../types/education.ts'
import type { Patient } from '../../../../types/patient.ts'
import { estRepondu } from '../../DiagnosticEducatif/diagnostic.form.tsx'

export type PartiesDuBilan = {
  diagnostic: boolean
  competences: boolean
  seances: boolean
  suite: boolean
}

export type BilanPdfProps = {
  patient: Patient
  parties: PartiesDuBilan
  etablissement: string
  service: string
  auteur: string
  diagnostic?: DiagnosticEducatif
  modele?: DiagnosticEducatifTemplate
  education: Education
  competences: Competence[]
  seances: { nom: string; suivies: number }[]
  total: Seances
}

const s = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 10,
    fontFamily: 'Helvetica',
    color: '#1f2937',
  },
  entete: { fontSize: 8, color: '#6b7280', marginBottom: 12 },
  titre: { fontSize: 18, fontFamily: 'Helvetica-Bold', marginBottom: 2 },
  sousTitre: { fontSize: 10, color: '#4b5563', marginBottom: 14 },
  identite: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 4,
    padding: 8,
    marginBottom: 14,
  },
  h2: {
    fontSize: 12,
    fontFamily: 'Helvetica-Bold',
    marginTop: 12,
    marginBottom: 6,
  },
  h3: { fontSize: 10, fontFamily: 'Helvetica-Bold', marginTop: 6 },
  ligne: { flexDirection: 'row', marginBottom: 3 },
  libelle: { width: '45%', color: '#4b5563' },
  valeur: { width: '55%' },
  pied: {
    position: 'absolute',
    bottom: 24,
    left: 40,
    right: 40,
    fontSize: 8,
    color: '#6b7280',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
})

export const texteDeReponse = (
  q: DiagnosticQuestion,
  v: AnswerValue | undefined,
): string => {
  if (!estRepondu(v)) {
    return ''
  }
  if (Array.isArray(v)) {
    return v.join(', ')
  }
  if (typeof v === 'boolean') {
    return v ? 'Oui' : 'Non'
  }
  if (q.type === 'date' && typeof v === 'string') {
    return dayjs(v).format('DD/MM/YYYY')
  }
  if (q.type === 'scale') {
    return `${v}/${q.max ?? 10}`
  }
  return q.unit ? `${v} ${q.unit}` : String(v)
}

const niveau = (n?: keyof typeof NIVEAU_LABEL) => (n ? NIVEAU_LABEL[n] : '—')

const STATUT: Record<string, string> = {
  en_cours: 'en cours',
  atteint: 'atteint',
  abandonne: 'abandonné',
}

function Diagnostic({
  diagnostic,
  modele,
}: Pick<BilanPdfProps, 'diagnostic' | 'modele'>) {
  if (!(diagnostic && modele)) {
    return <Text>Aucun diagnostic éducatif.</Text>
  }
  return (
    <View>
      <Text style={s.sousTitre}>
        {modele.name}, du {dayjs(diagnostic.createdAt).format('DD/MM/YYYY')}
      </Text>
      {modele.sections.map((section) => {
        const lignes = section.questions
          .map((q) => [q, texteDeReponse(q, diagnostic.answers[q.id])] as const)
          .filter(([, texte]) => texte)
        if (!lignes.length) {
          return null
        }
        return (
          <View key={section.id} wrap={false}>
            <Text style={s.h3}>{section.label}</Text>
            {lignes.map(([q, texte]) => (
              <View key={q.id} style={s.ligne}>
                <Text style={s.libelle}>{q.label}</Text>
                <Text style={s.valeur}>{texte}</Text>
              </View>
            ))}
          </View>
        )
      })}
    </View>
  )
}

function Competences({
  education,
  competences,
}: Pick<BilanPdfProps, 'education' | 'competences'>) {
  const evaluees = competences.filter((c) => education.evaluations[c.id])
  return (
    <View>
      <Text style={s.h3}>Compétences (entrée, en cours, fin)</Text>
      {evaluees.length === 0 && <Text>Aucune compétence évaluée.</Text>}
      {evaluees.map((c) => {
        const e = education.evaluations[c.id] ?? {}
        return (
          <View key={c.id} style={s.ligne}>
            <Text style={s.libelle}>{c.label}</Text>
            <Text style={s.valeur}>
              {niveau(e.entree?.niveau)} › {niveau(e.en_cours?.niveau)} ›{' '}
              {niveau(e.fin?.niveau)}
            </Text>
          </View>
        )
      })}
      <Text style={s.h3}>Objectifs négociés</Text>
      {education.objectifs.length === 0 && <Text>Aucun objectif.</Text>}
      {education.objectifs.map((o) => (
        <Text key={o.id} style={{ marginBottom: 3 }}>
          {o.texte} · {STATUT[o.statut] ?? o.statut}
          {o.echeance
            ? ` · échéance ${dayjs(o.echeance).format('DD/MM/YYYY')}`
            : ''}
        </Text>
      ))}
    </View>
  )
}

export default function BilanPDF(props: BilanPdfProps) {
  const { patient, parties, education, seances, total } = props
  return (
    <Document title={`Bilan éducatif ${patient.lastName} ${patient.firstName}`}>
      <Page size="A4" style={s.page}>
        <Text style={s.entete}>
          {props.etablissement} · {props.service}
        </Text>
        <Text style={s.titre}>Bilan éducatif</Text>
        <View style={s.identite}>
          <Text style={{ fontFamily: 'Helvetica-Bold' }}>
            {patient.lastName?.toUpperCase()} {patient.firstName}
          </Text>
          {patient.birthDate && (
            <Text>
              né(e) le {dayjs(patient.birthDate).format('DD/MM/YYYY')}
            </Text>
          )}
          <Text style={{ color: '#6b7280' }}>INS : en attente</Text>
        </View>

        {parties.diagnostic && (
          <View>
            <Text style={s.h2}>Diagnostic éducatif</Text>
            <Diagnostic diagnostic={props.diagnostic} modele={props.modele} />
          </View>
        )}
        {parties.competences && (
          <View>
            <Text style={s.h2}>Compétences et objectifs</Text>
            <Competences
              education={education}
              competences={props.competences}
            />
          </View>
        )}
        {parties.seances && (
          <View wrap={false}>
            <Text style={s.h2}>
              Séances suivies · {total.suivies} sur {total.prevues}
            </Text>
            <Text>
              {seances.map((x) => `${x.nom} ×${x.suivies}`).join(', ') ||
                'Aucune séance suivie.'}
            </Text>
          </View>
        )}
        {parties.suite && (
          <View wrap={false}>
            <Text style={s.h2}>Suite proposée</Text>
            <Text>{education.suiteProposee || '—'}</Text>
          </View>
        )}

        <View style={s.pied} fixed>
          <Text>
            Établi par {props.auteur || '—'} le {dayjs().format('DD/MM/YYYY')}
          </Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `${pageNumber} / ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  )
}
