import { initiales, teinteDe } from '@etepea/ui/pastille'
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import dayjs from 'dayjs'
import type { ReactNode } from 'react'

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
  // Coordonnées du service (Réglages › Espace patient) et première séance du programme.
  telephone?: string | null
  debut?: string | null
  diagnostic?: DiagnosticEducatif
  modele?: DiagnosticEducatifTemplate
  education: Education
  competences: Competence[]
  seances: ({ nom: string } & Seances)[]
  total: Seances
}

// Maquette 49b : compte rendu dans l'ordre du parcours.
const BLEU = '#1d4ed8'
const GRIS = '#475569'
const PALE = '#94a3b8'
const FILET = '#e2e8f0'
const GRAS = 'Helvetica-Bold'

const s = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingHorizontal: 40,
    paddingBottom: 56,
    fontSize: 9.5,
    fontFamily: 'Helvetica',
    color: '#1f2937',
  },
  entete: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingBottom: 10,
    borderBottomWidth: 1.5,
    borderBottomColor: BLEU,
  },
  pastille: {
    width: 34,
    height: 34,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  pastilleTexte: { fontFamily: GRAS, fontSize: 12 },
  etab: { fontFamily: GRAS, fontSize: 9.5 },
  petit: { fontSize: 8.5, color: GRIS },
  pale: { fontSize: 8, color: PALE },
  titre: { fontFamily: GRAS, fontSize: 16, color: BLEU, textAlign: 'right' },
  identite: {
    flexDirection: 'row',
    marginTop: 12,
    padding: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: FILET,
    borderRadius: 4,
  },
  champ: { flex: 1 },
  etiquette: {
    fontSize: 7,
    color: PALE,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  h2: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 6,
  },
  numero: {
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: BLEU,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  numeroTexte: {
    color: '#ffffff',
    fontFamily: GRAS,
    fontSize: 8,
    lineHeight: 1,
  },
  h2Texte: { fontFamily: GRAS, fontSize: 11.5, color: '#0f172a' },
  h2Filet: { flex: 1, height: 1, backgroundColor: FILET, marginLeft: 8 },
  h3: {
    fontFamily: GRAS,
    fontSize: 8,
    color: BLEU,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 7,
    marginBottom: 2,
  },
  ligne: { flexDirection: 'row', paddingVertical: 3, paddingHorizontal: 6 },
  alterne: { backgroundColor: '#f8fafc' },
  libelle: { width: '42%', color: GRIS, paddingRight: 8 },
  valeur: { width: '58%' },
  enteteTableau: {
    flexDirection: 'row',
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: FILET,
  },
  rangee: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  pilule: {
    paddingTop: 2,
    paddingBottom: 1,
    paddingHorizontal: 5,
    borderRadius: 6,
  },
  piluleTexte: { fontSize: 7.5, fontFamily: GRAS, lineHeight: 1 },
  suite: {
    borderLeftWidth: 2.5,
    borderLeftColor: BLEU,
    backgroundColor: '#eff6ff',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  barre: { height: 5, borderRadius: 3, backgroundColor: FILET, flex: 1 },
  pied: {
    position: 'absolute',
    bottom: 22,
    left: 40,
    right: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: PALE,
    borderTopWidth: 1,
    borderTopColor: FILET,
    paddingTop: 6,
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

// Pastilles de niveau et d'état : rouge, ambre, vert, comme à l'écran.
const TEINTES: Record<string, [string, string]> = {
  non_acquis: ['#fee2e2', '#991b1b'],
  en_cours: ['#fef3c7', '#92400e'],
  acquis: ['#dcfce7', '#166534'],
  atteint: ['#dcfce7', '#166534'],
  abandonne: ['#f1f5f9', '#475569'],
}

function Pilule({ cle, texte }: { cle?: string; texte?: string }) {
  if (!(cle && texte)) {
    return <Text style={{ color: PALE }}>—</Text>
  }
  const [fond, encre] = TEINTES[cle] ?? ['#f1f5f9', GRIS]
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={[s.pilule, { backgroundColor: fond }]}>
        <Text style={[s.piluleTexte, { color: encre }]}>{texte}</Text>
      </View>
    </View>
  )
}

function Partie({
  numero,
  titre,
  children,
  insecable = false,
}: {
  numero: number
  titre: string
  children: ReactNode
  insecable?: boolean
}) {
  return (
    <View wrap={!insecable}>
      <View minPresenceAhead={60} style={s.h2}>
        <View style={s.numero}>
          <Text style={s.numeroTexte}>{numero}</Text>
        </View>
        <Text style={s.h2Texte}>{titre}</Text>
        <View style={s.h2Filet} />
      </View>
      {children}
    </View>
  )
}

const STATUT: Record<string, string> = {
  en_cours: 'En cours',
  atteint: 'Atteint',
  abandonne: 'Abandonné',
}

function Diagnostic({
  diagnostic,
  modele,
}: Pick<BilanPdfProps, 'diagnostic' | 'modele'>) {
  if (!(diagnostic && modele)) {
    return <Text style={{ color: GRIS }}>Aucun diagnostic éducatif.</Text>
  }
  return (
    <View>
      <Text style={s.petit}>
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
            {lignes.map(([q, texte], rang) => (
              <View
                key={q.id}
                style={rang % 2 === 0 ? [s.ligne, s.alterne] : s.ligne}
              >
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

const TEMPS = ['entree', 'en_cours', 'fin'] as const
const COLONNE = { width: '18%' }

function Competences({
  education,
  competences,
}: Pick<BilanPdfProps, 'education' | 'competences'>) {
  const evaluees = competences.filter((c) => education.evaluations[c.id])
  return (
    <View>
      <Text style={s.h3}>Compétences</Text>
      {evaluees.length === 0 ? (
        <Text style={{ color: GRIS }}>Aucune compétence évaluée.</Text>
      ) : (
        <View>
          <View style={s.enteteTableau}>
            <Text style={[s.etiquette, { width: '46%' }]}>Compétence</Text>
            <Text style={[s.etiquette, COLONNE]}>Entrée</Text>
            <Text style={[s.etiquette, COLONNE]}>En cours</Text>
            <Text style={[s.etiquette, COLONNE]}>Fin</Text>
          </View>
          {evaluees.map((c) => {
            const e = education.evaluations[c.id] ?? {}
            return (
              <View key={c.id} style={s.rangee} wrap={false}>
                <Text style={{ width: '46%', paddingRight: 6 }}>{c.label}</Text>
                {TEMPS.map((t) => {
                  const n = e[t]?.niveau
                  return (
                    <View key={t} style={COLONNE}>
                      <Pilule cle={n} texte={n ? NIVEAU_LABEL[n] : undefined} />
                    </View>
                  )
                })}
              </View>
            )
          })}
        </View>
      )}
      <Text style={s.h3}>Objectifs négociés</Text>
      {education.objectifs.length === 0 && (
        <Text style={{ color: GRIS }}>Aucun objectif.</Text>
      )}
      {education.objectifs.map((o) => (
        <View
          key={o.id}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 2.5,
          }}
          wrap={false}
        >
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 2,
              borderWidth: 1,
              borderColor: o.statut === 'atteint' ? '#16a34a' : '#cbd5e1',
              backgroundColor: o.statut === 'atteint' ? '#16a34a' : '#ffffff',
              marginRight: 6,
            }}
          />
          <Text style={{ flex: 1, paddingRight: 6 }}>
            {o.texte}
            {o.echeance && (
              <Text style={{ color: PALE }}>
                {' '}
                · échéance {dayjs(o.echeance).format('DD/MM/YYYY')}
              </Text>
            )}
          </Text>
          <Pilule cle={o.statut} texte={STATUT[o.statut] ?? o.statut} />
        </View>
      ))}
    </View>
  )
}

function SeancesSuivies({
  seances,
  total,
}: Pick<BilanPdfProps, 'seances' | 'total'>) {
  const assiduite = total.prevues
    ? Math.round((total.suivies / total.prevues) * 100)
    : null
  return (
    <View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          marginBottom: 5,
        }}
      >
        {assiduite !== null && (
          <Text
            style={{
              fontFamily: GRAS,
              fontSize: 15,
              color: BLEU,
              marginRight: 6,
            }}
          >
            {assiduite} %
          </Text>
        )}
        <Text style={s.petit}>
          {assiduite === null ? '' : "d'assiduité · "}
          {total.suivies} séance{total.suivies > 1 ? 's' : ''} suivie
          {total.suivies > 1 ? 's' : ''} sur {total.prevues} prévue
          {total.prevues > 1 ? 's' : ''}
        </Text>
      </View>
      {seances.map((x) => (
        <View
          key={x.nom}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 2,
          }}
          wrap={false}
        >
          <Text style={{ width: '32%', paddingRight: 6 }}>{x.nom}</Text>
          <View style={s.barre}>
            <View
              style={{
                width: `${x.prevues ? Math.round((x.suivies / x.prevues) * 100) : 0}%`,
                height: 5,
                borderRadius: 3,
                backgroundColor: BLEU,
              }}
            />
          </View>
          <Text style={{ width: 40, textAlign: 'right', color: GRIS }}>
            {x.suivies} / {x.prevues}
          </Text>
        </View>
      ))}
    </View>
  )
}

function Entete({ props }: { props: BilanPdfProps }) {
  const [fond, encre] = teinteDe(props.etablissement || props.service)
  return (
    <View fixed style={s.entete}>
      <View style={[s.pastille, { backgroundColor: fond }]}>
        <Text style={[s.pastilleTexte, { color: encre }]}>
          {initiales(props.etablissement || props.service || 'E')}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.etab}>{props.etablissement}</Text>
        <Text style={s.petit}>
          {props.service} · Programme d'éducation thérapeutique
        </Text>
        {props.telephone && <Text style={s.pale}>Tél. {props.telephone}</Text>}
      </View>
      <View>
        <Text style={s.titre}>Bilan éducatif</Text>
        {/* Sur les pages suivantes, le patient plutôt que la date. */}
        <Text
          render={({ pageNumber }) =>
            pageNumber > 1
              ? `${props.patient.lastName?.toUpperCase()} ${props.patient.firstName}`
              : `${props.diagnostic?.title ?? 'Bilan'} · ${dayjs().format('DD/MM/YYYY')}`
          }
          style={[s.petit, { textAlign: 'right' }]}
        />
      </View>
    </View>
  )
}

function Identite({
  patient,
  debut,
}: Pick<BilanPdfProps, 'patient' | 'debut'>) {
  const champ = (etiquette: string, valeur: string, flex = 1) => (
    <View style={[s.champ, { flex }]}>
      <Text style={s.etiquette}>{etiquette}</Text>
      <Text style={{ fontFamily: GRAS }}>{valeur}</Text>
    </View>
  )
  return (
    <View style={s.identite}>
      {champ(
        'Patient',
        `${patient.lastName?.toUpperCase()} ${patient.firstName}`,
        1.4,
      )}
      {champ(
        'Né(e) le',
        patient.birthDate ? dayjs(patient.birthDate).format('DD/MM/YYYY') : '—',
      )}
      {champ('INS', 'en attente')}
      {champ(
        'Programme',
        debut ? `depuis le ${dayjs(debut).format('DD/MM/YYYY')}` : '—',
      )}
    </View>
  )
}

export default function BilanPDF(props: BilanPdfProps) {
  const { patient, parties, education, seances, total } = props
  let numero = 0
  const suivant = () => {
    numero += 1
    return numero
  }
  return (
    <Document title={`Bilan éducatif ${patient.lastName} ${patient.firstName}`}>
      <Page size="A4" style={s.page}>
        <Entete props={props} />
        <Identite debut={props.debut} patient={patient} />

        {parties.diagnostic && (
          <Partie numero={suivant()} titre="Diagnostic éducatif">
            <Diagnostic diagnostic={props.diagnostic} modele={props.modele} />
          </Partie>
        )}
        {parties.competences && (
          <Partie numero={suivant()} titre="Compétences et objectifs">
            <Competences
              competences={props.competences}
              education={education}
            />
          </Partie>
        )}
        {parties.seances && (
          <Partie insecable numero={suivant()} titre="Séances suivies">
            <SeancesSuivies seances={seances} total={total} />
          </Partie>
        )}
        {parties.suite && (
          <Partie insecable numero={suivant()} titre="Suite proposée">
            <View style={s.suite}>
              <Text>{education.suiteProposee || '—'}</Text>
            </View>
          </Partie>
        )}

        <View fixed style={s.pied}>
          <Text>
            Établi par {props.auteur || '—'} le {dayjs().format('DD/MM/YYYY')}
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
