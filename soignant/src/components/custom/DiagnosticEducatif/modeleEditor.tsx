import { Archive, Undo2 } from 'lucide-react'
import {
  type DragEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { ConfirmDeleteForm } from '@/components/custom/popup/confirmDeleteForm.tsx'
import {
  CarteConteneur,
  EtatEnregistrement,
  type EtatSauvegarde,
  type GlisserLigne,
  GrilleEditeur,
  Inspecteur,
  InspecteurVide,
  LigneElement,
  PiedAjouter,
  SommaireAjouter,
  SommaireLigne,
  SommaireSurtitre,
  TexteModifiable,
} from '@/components/settings/editeur.tsx'
import {
  IconButton,
  MoveButtons,
  RestoreButton,
} from '@/components/settings/iconButton.tsx'
import { poserImageDeGlisser } from '@/components/settings/settingsCard.tsx'
import { VueSupprimesToggle } from '@/components/settings/vueSupprimesToggle.tsx'
import {
  nouvelId,
  QUESTION_FAMILLE,
  QUESTION_TYPE_LABEL,
  questionParDefaut,
} from '@/constants/diagnosticQuestion.constant.ts'
import type {
  DiagnosticQuestion,
  DiagnosticSection,
} from '@/types/diagnosticEducatif.ts'
import { QuestionDetail } from './questionDetail.tsx'
import { TypePicker } from './typePicker.tsx'

type Props = {
  sections: DiagnosticSection[]
  answerCounts: Record<string, number>
  readOnly?: boolean
  saving?: boolean
  onSave: (sections: DiagnosticSection[]) => Promise<unknown>
  // Entête propre à l'écran (nom du modèle, retour) au-dessus des trois colonnes.
  header?: ReactNode
}

// Pause de frappe avant l'enregistrement automatique du modèle.
const DELAI_ENREGISTREMENT = 800

const messageRetrait = (n: number) =>
  `${n > 1 ? `Les ${n} diagnostics qui y ont répondu gardent leur réponse` : 'Le diagnostic qui y a répondu garde sa réponse'}, affichée grisée en fin de section. Les autres diagnostics, et les nouveaux, n'afficheront plus la question. Vous pourrez la remettre depuis la vue « Retirées ».`

const maintenant = () => new Date().toISOString()

const deplacer = <T,>(liste: T[], de: number, vers: number) => {
  const copie = [...liste]
  const [item] = copie.splice(de, 1)
  if (item !== undefined) {
    copie.splice(vers, 0, item)
  }
  return copie
}

// Les groupes dans l'ordre de leur première section : le sommaire suit l'ordre du modèle.
export const groupesDe = (sections: DiagnosticSection[]) => {
  const groupes: { nom: string; sections: DiagnosticSection[] }[] = []
  for (const section of sections) {
    const dernier = groupes.at(-1)
    if (dernier && dernier.nom === section.group) {
      dernier.sections.push(section)
    } else {
      groupes.push({ nom: section.group, sections: [section] })
    }
  }
  return groupes
}

// Le back refuse un libellé vide : un modèle qui en a un attend d'être corrigé.
const estValide = (sections: DiagnosticSection[]) =>
  sections.every(
    (s) => s.label.trim() && s.questions.every((q) => q.label.trim()),
  )

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

// Ce qu'on lit sous le libellé d'une question : ses réponses, son échelle, son unité.
const apercuDe = (q: DiagnosticQuestion, reponses: number) => {
  const details =
    q.options?.join(' · ') ||
    (q.type === 'scale' &&
      [q.minLabel ?? q.min, q.maxLabel ?? q.max]
        .filter((x) => x !== null && x !== undefined && x !== '')
        .join(' → ')) ||
    (q.type === 'number' && q.unit) ||
    QUESTION_TYPE_LABEL[q.type]
  return reponses > 0 ? `${details} · ${pluriel(reponses, 'réponse')}` : details
}

type Glisse = { kind: 'question' | 'section'; id: string }

// Dépôt sur une section du sommaire : une section s'insère avant elle (et rejoint son groupe),
// une question part en fin de section. Rien à faire : null.
const deposer = (
  sections: DiagnosticSection[],
  source: Glisse,
  cibleId: string,
): DiagnosticSection[] | null => {
  if (source.id === cibleId) {
    return null
  }
  if (source.kind === 'section') {
    const deplacee = sections.find((s) => s.id === source.id)
    const avant = sections.find((s) => s.id === cibleId)
    if (!deplacee || !avant) {
      return null
    }
    const reste = sections.filter((s) => s.id !== source.id)
    reste.splice(reste.indexOf(avant), 0, { ...deplacee, group: avant.group })
    return reste
  }
  const origine = sections.find((s) =>
    s.questions.some((q) => q.id === source.id),
  )
  const q = origine?.questions.find((x) => x.id === source.id)
  if (!origine || !q || origine.id === cibleId) {
    return null
  }
  return sections.map((s) => {
    if (s.id === origine.id) {
      return { ...s, questions: s.questions.filter((x) => x.id !== q.id) }
    }
    return s.id === cibleId ? { ...s, questions: [...s.questions, q] } : s
  })
}

// Enregistrement automatique : après une pause de frappe, et en quittant l'éditeur.
function useEnregistrementAuto(
  sections: DiagnosticSection[],
  aEnregistrer: boolean,
  marquerEnregistre: () => void,
  onSave: Props['onSave'],
  readOnly: boolean,
) {
  const [erreur, setErreur] = useState(false)
  const valide = estValide(sections)
  const etat = useRef({ sections, aEnregistrer, valide, onSave })
  etat.current = { sections, aEnregistrer, valide, onSave }

  useEffect(() => {
    if (readOnly || !aEnregistrer || !valide) {
      return
    }
    // `onSave` lu au moment d'enregistrer : l'appelant en refait un à chaque rendu.
    const minuteur = setTimeout(() => {
      marquerEnregistre()
      etat.current.onSave(sections).then(
        () => setErreur(false),
        () => setErreur(true),
      )
    }, DELAI_ENREGISTREMENT)
    return () => clearTimeout(minuteur)
  }, [sections, aEnregistrer, valide, readOnly, marquerEnregistre])

  useEffect(
    () => () => {
      const e = etat.current
      if (!readOnly && e.aEnregistrer && e.valide) {
        void e.onSave(e.sections)
      }
    },
    [readOnly],
  )

  const statut: { etat: EtatSauvegarde; message?: string } = valide
    ? erreur
      ? { etat: 'a-corriger' }
      : aEnregistrer
        ? { etat: 'en-cours' }
        : { etat: 'enregistre' }
    : { etat: 'a-corriger', message: 'Libellé vide : non enregistré' }
  return statut
}

const messageVide = (n: number, retirees: boolean) => {
  if (n > 0) {
    return undefined
  }
  return retirees
    ? 'Aucune question retirée dans cette section.'
    : 'Aucune question dans cette section.'
}

// Glisser une question sur une autre la range à sa place (le dépôt sur le sommaire est géré par l'éditeur).
function useGlisserQuestions(
  section: DiagnosticSection | null,
  fige: boolean,
  changerQuestions: (questions: DiagnosticQuestion[]) => void,
) {
  const [glisse, setGlisse] = useState<Glisse | null>(null)
  const [cible, setCible] = useState<string | null>(null)
  const [survol, setSurvol] = useState<string | null>(null)
  const questions = section?.questions ?? []

  const finGlisser = () => {
    setGlisse(null)
    setCible(null)
    setSurvol(null)
  }

  const deposerSurQuestion = (cibleId: string) => {
    const source = glisse
    finGlisser()
    if (source?.kind !== 'question') {
      return
    }
    const de = questions.findIndex((q) => q.id === source.id)
    const vers = questions.findIndex((q) => q.id === cibleId)
    if (de >= 0 && vers >= 0 && de !== vers) {
      changerQuestions(deplacer(questions, de, vers))
    }
  }

  const glisserQuestion = (q: DiagnosticQuestion): GlisserLigne | undefined =>
    fige
      ? undefined
      : {
          onDragStart: (e: DragEvent<HTMLLIElement>) => {
            e.dataTransfer.effectAllowed = 'move'
            poserImageDeGlisser(e.dataTransfer, q.label)
            setGlisse({ kind: 'question', id: q.id })
          },
          onDragOver: (e: DragEvent<HTMLLIElement>) => {
            if (glisse?.kind === 'question') {
              e.preventDefault()
              setSurvol(q.id)
            }
          },
          onDrop: (e: DragEvent<HTMLLIElement>) => {
            e.preventDefault()
            deposerSurQuestion(q.id)
          },
          onDragEnd: finGlisser,
        }

  const repereDe = (id: string): 'before' | 'after' | undefined => {
    if (glisse?.kind !== 'question' || survol !== id || glisse.id === id) {
      return undefined
    }
    const ids = questions.map((q) => q.id)
    return ids.indexOf(glisse.id) < ids.indexOf(id) ? 'after' : 'before'
  }

  return {
    glisse,
    setGlisse,
    cible,
    setCible,
    finGlisser,
    glisserQuestion,
    repereDe,
  }
}

export function ModeleEditor({
  sections: initiales,
  answerCounts,
  readOnly = false,
  saving = false,
  onSave,
  header,
}: Props) {
  const [sections, setSections] = useState(initiales)
  const [aEnregistrer, setAEnregistrer] = useState(false)
  const [sectionId, setSectionId] = useState<string | null>(
    initiales[0]?.id ?? null,
  )
  const [questionId, setQuestionId] = useState<string | null>(null)
  const [retirees, setRetirees] = useState(false)
  const [choixType, setChoixType] = useState(false)
  const [aRetirer, setARetirer] = useState<DiagnosticQuestion | null>(null)

  // Une relecture du serveur ne remplace pas une saisie qui n'est pas encore partie.
  const enAttente = useRef(false)
  enAttente.current = aEnregistrer
  useEffect(() => {
    if (!enAttente.current) {
      setSections(initiales)
    }
  }, [initiales])

  const marquerEnregistre = useMemo(() => () => setAEnregistrer(false), [])
  const statut = useEnregistrementAuto(
    sections,
    aEnregistrer,
    marquerEnregistre,
    onSave,
    readOnly,
  )

  const reponsesDe = (id: string) => answerCounts[id] ?? 0
  const visiblesSections = sections.filter(
    (s) => retirees || !s.archivedAt || s.id === sectionId,
  )
  const section = sections.find((s) => s.id === sectionId) ?? null
  const question = section?.questions.find((q) => q.id === questionId) ?? null
  const actives = section?.questions.filter((q) => !q.archivedAt) ?? []
  const questionsRetirees = section?.questions.filter((q) => q.archivedAt) ?? []
  const visibles = retirees ? questionsRetirees : actives
  const groupes = groupesDe(visiblesSections)
  const nombreRetires =
    sections.filter((s) => s.archivedAt).length +
    sections.flatMap((s) => s.questions.filter((q) => q.archivedAt)).length

  const changer = (next: DiagnosticSection[]) => {
    setSections(next)
    setAEnregistrer(true)
  }
  const changerSection = (patch: Partial<DiagnosticSection>) =>
    changer(sections.map((s) => (s.id === sectionId ? { ...s, ...patch } : s)))
  const changerQuestions = (questions: DiagnosticQuestion[]) =>
    changerSection({ questions })
  const remplacerQuestion = (q: DiagnosticQuestion) =>
    changerQuestions(
      (section?.questions ?? []).map((x) => (x.id === q.id ? q : x)),
    )

  const choisirSection = (id: string) => {
    setSectionId(id)
    setQuestionId(null)
  }

  const ajouterSection = () => {
    const nouvelle: DiagnosticSection = {
      id: nouvelId('s'),
      label: 'Nouvelle section',
      group: section?.group ?? '',
      questions: [],
    }
    const rang = section ? sections.indexOf(section) + 1 : sections.length
    const next = [...sections]
    next.splice(rang, 0, nouvelle)
    changer(next)
    setRetirees(false)
    choisirSection(nouvelle.id)
  }

  // Une section qui a des réponses se retire (grisée côté patient), sinon elle disparaît.
  const retirerSection = () => {
    if (!section) {
      return
    }
    const repondue = section.questions.some((q) => reponsesDe(q.id) > 0)
    changer(
      repondue
        ? sections.map((s) =>
            s.id === section.id ? { ...s, archivedAt: maintenant() } : s,
          )
        : sections.filter((s) => s.id !== section.id),
    )
    if (!repondue) {
      choisirSection(sections.find((s) => s.id !== section.id)?.id ?? '')
    }
  }

  const ajouterQuestion = (type: DiagnosticQuestion['type']) => {
    const nouvelle = questionParDefaut(type)
    changerQuestions([...(section?.questions ?? []), nouvelle])
    setRetirees(false)
    setQuestionId(nouvelle.id)
    setChoixType(false)
  }

  const dupliquer = (q: DiagnosticQuestion) => {
    const copie = { ...q, id: nouvelId('q'), label: `${q.label} (copie)` }
    const liste = section?.questions ?? []
    const rang = liste.findIndex((x) => x.id === q.id) + 1
    changerQuestions([...liste.slice(0, rang), copie, ...liste.slice(rang)])
    setQuestionId(copie.id)
  }

  const retirer = (q: DiagnosticQuestion) => {
    const liste = section?.questions ?? []
    changerQuestions(
      reponsesDe(q.id) > 0
        ? liste.map((x) =>
            x.id === q.id ? { ...x, archivedAt: maintenant() } : x,
          )
        : liste.filter((x) => x.id !== q.id),
    )
    setQuestionId(null)
    setARetirer(null)
  }

  const deplacerSection = (sens: -1 | 1) => {
    if (section) {
      const rang = sections.indexOf(section)
      changer(deplacer(sections, rang, rang + sens))
    }
  }

  const {
    glisse,
    setGlisse,
    cible,
    setCible,
    finGlisser,
    glisserQuestion,
    repereDe,
  } = useGlisserQuestions(
    section,
    readOnly || retirees || !!section?.archivedAt,
    changerQuestions,
  )

  const deposerSurSection = (cibleId: string) => {
    const source = glisse
    finGlisser()
    const next = source && deposer(sections, source, cibleId)
    if (next) {
      changer(next)
      if (source.kind === 'question' && questionId === source.id) {
        setQuestionId(null)
      }
    }
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col gap-4 overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">{header}</div>
        <div className="flex flex-wrap items-center gap-4">
          {!readOnly && (
            <EtatEnregistrement
              etat={saving ? 'en-cours' : statut.etat}
              message={statut.message}
            />
          )}
          <VueSupprimesToggle
            showDeleted={retirees}
            onShowDeletedChange={(v) => {
              setRetirees(v)
              setQuestionId(null)
            }}
            label="Questions à afficher"
            libelles={['Actives', 'Retirées']}
          >
            <span className="ml-1 rounded-full bg-border px-[7px] text-xs text-[#475569] tabular-nums">
              {nombreRetires}
            </span>
          </VueSupprimesToggle>
        </div>
      </div>

      <GrilleEditeur>
        <SommaireDuModele
          groupes={groupes}
          sectionId={sectionId}
          readOnly={readOnly}
          glisse={glisse}
          cible={cible}
          setCible={setCible}
          onChoisir={choisirSection}
          onGlisser={(id) => setGlisse({ kind: 'section', id })}
          onDeposer={deposerSurSection}
          onFin={finGlisser}
          onAjouter={ajouterSection}
        />

        <CarteDeSection
          section={section}
          sections={sections}
          visibles={visibles}
          actives={actives.length}
          retirees={retirees}
          readOnly={readOnly}
          onChange={changerSection}
          onDeplacer={deplacerSection}
          onRetirer={retirerSection}
          onAjouter={() => setChoixType(true)}
        >
          {visibles.map((q) => (
            <LigneQuestion
              key={q.id}
              question={q}
              reponses={reponsesDe(q.id)}
              selectionnee={q.id === questionId}
              glisser={glisserQuestion(q)}
              repere={repereDe(q.id)}
              enDeplacement={glisse?.kind === 'question' && glisse.id === q.id}
              onOuvrir={() => setQuestionId(q.id)}
              onRemettre={
                retirees && !readOnly
                  ? () => remplacerQuestion({ ...q, archivedAt: null })
                  : undefined
              }
            />
          ))}
        </CarteDeSection>

        {question && section ? (
          <QuestionDetail
            key={question.id}
            question={question}
            section={section.label}
            reponses={reponsesDe(question.id)}
            readOnly={readOnly}
            onChange={remplacerQuestion}
            onDupliquer={() => dupliquer(question)}
            onRetirer={() =>
              reponsesDe(question.id) > 0
                ? setARetirer(question)
                : retirer(question)
            }
            onRemettre={() =>
              remplacerQuestion({ ...question, archivedAt: null })
            }
            onFermer={() => setQuestionId(null)}
          />
        ) : (
          <Inspecteur libelle="Aucune question choisie">
            <InspecteurVide>
              Sélectionnez une question pour la modifier.
            </InspecteurVide>
          </Inspecteur>
        )}
      </GrilleEditeur>

      <TypePicker
        open={choixType}
        onOpenChange={setChoixType}
        onChoisir={ajouterQuestion}
      />

      <ConfirmDeleteForm
        open={!!aRetirer}
        setOpen={(open) => !open && setARetirer(null)}
        onConfirm={() => aRetirer && retirer(aRetirer)}
        title={`Retirer « ${aRetirer?.label ?? ''} » du modèle ?`}
        description={messageRetrait(reponsesDe(aRetirer?.id ?? ''))}
        confirmLabel="Retirer"
      />
    </div>
  )
}

function SommaireDuModele({
  groupes,
  sectionId,
  readOnly,
  glisse,
  cible,
  setCible,
  onChoisir,
  onGlisser,
  onDeposer,
  onFin,
  onAjouter,
}: {
  groupes: ReturnType<typeof groupesDe>
  sectionId: string | null
  readOnly: boolean
  glisse: Glisse | null
  cible: string | null
  setCible: (f: (c: string | null) => string | null) => void
  onChoisir: (id: string) => void
  onGlisser: (id: string) => void
  onDeposer: (id: string) => void
  onFin: () => void
  onAjouter: () => void
}) {
  return (
    <nav aria-label="Sommaire du modèle" className="flex flex-col gap-0.5">
      {groupes.map((groupe) => (
        <div
          key={`${groupe.nom}-${groupe.sections[0]?.id}`}
          className="flex flex-col gap-0.5"
        >
          {groupe.nom && <SommaireSurtitre>{groupe.nom}</SommaireSurtitre>}
          {groupe.sections.map((s) => (
            <SommaireLigne
              key={s.id}
              libelle={s.label || 'Sans libellé'}
              compte={s.questions.filter((q) => !q.archivedAt).length}
              courante={s.id === sectionId}
              retiree={!!s.archivedAt}
              glissable={!readOnly && !s.archivedAt}
              cible={cible === s.id && glisse?.id !== s.id}
              aDeposer={glisse?.kind === 'question'}
              onClick={() => onChoisir(s.id)}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move'
                onGlisser(s.id)
              }}
              onDragOver={(e) => {
                if (glisse && !s.archivedAt) {
                  e.preventDefault()
                  setCible(() => s.id)
                }
              }}
              onDragLeave={() => setCible((c) => (c === s.id ? null : c))}
              onDrop={(e) => {
                e.preventDefault()
                onDeposer(s.id)
              }}
              onDragEnd={onFin}
            />
          ))}
        </div>
      ))}
      {!readOnly && (
        <SommaireAjouter onClick={onAjouter}>Nouvelle section</SommaireAjouter>
      )}
    </nav>
  )
}

function MetaDeSection({
  section,
  questions,
  readOnly,
  onChange,
}: {
  section: DiagnosticSection
  questions: number
  readOnly: boolean
  onChange: (patch: Partial<DiagnosticSection>) => void
}) {
  return (
    <>
      <span>Groupe :</span>
      <TexteModifiable
        valeur={section.group}
        onChange={
          readOnly || section.archivedAt
            ? undefined
            : (group) => onChange({ group })
        }
        libelleChamp="Groupe de la section"
        libelleBouton="Changer de groupe"
        placeholder="Qu'est-ce qu'il sait ?"
        className="text-text-dark"
      >
        {section.group || 'aucun'}
      </TexteModifiable>
      <span aria-hidden="true">·</span>
      <span>{pluriel(questions, 'question')}</span>
    </>
  )
}

function ActionsDeSection({
  section,
  rang,
  total,
  onDeplacer,
  onChange,
  onRetirer,
}: {
  section: DiagnosticSection
  rang: number
  total: number
  onDeplacer: (sens: -1 | 1) => void
  onChange: (patch: Partial<DiagnosticSection>) => void
  onRetirer: () => void
}) {
  return (
    <>
      <MoveButtons
        upLabel="Monter la section"
        downLabel="Descendre la section"
        upDisabled={rang === 0}
        downDisabled={rang === total - 1}
        onUp={() => onDeplacer(-1)}
        onDown={() => onDeplacer(1)}
      />
      {section.archivedAt ? (
        <IconButton
          label="Remettre la section"
          onClick={() => onChange({ archivedAt: null })}
        >
          <Undo2 className="w-4 h-4" />
        </IconButton>
      ) : (
        <IconButton danger label="Retirer la section" onClick={onRetirer}>
          <Archive className="w-4 h-4" />
        </IconButton>
      )}
    </>
  )
}

function LigneQuestion({
  question: q,
  reponses,
  onRemettre,
  ...props
}: {
  question: DiagnosticQuestion
  reponses: number
  selectionnee: boolean
  glisser?: GlisserLigne
  repere?: 'before' | 'after'
  enDeplacement: boolean
  onOuvrir: () => void
  onRemettre?: () => void
}) {
  return (
    <LigneElement
      {...props}
      libelle={q.label || 'Sans libellé'}
      apercu={apercuDe(q, reponses)}
      type={QUESTION_FAMILLE[q.type]}
      marques={q.required ? ['obligatoire'] : []}
      actions={
        onRemettre ? (
          <RestoreButton
            onClick={(e) => {
              e.stopPropagation()
              onRemettre()
            }}
          />
        ) : undefined
      }
    />
  )
}

function CarteDeSection({
  section,
  sections,
  visibles,
  actives,
  retirees,
  readOnly,
  onChange,
  onDeplacer,
  onRetirer,
  onAjouter,
  children,
}: {
  section: DiagnosticSection | null
  sections: DiagnosticSection[]
  visibles: DiagnosticQuestion[]
  actives: number
  retirees: boolean
  readOnly: boolean
  onChange: (patch: Partial<DiagnosticSection>) => void
  onDeplacer: (sens: -1 | 1) => void
  onRetirer: () => void
  onAjouter: () => void
  children: ReactNode
}) {
  if (!section) {
    return (
      <CarteConteneur
        libelle="Modèle vide"
        titre="Aucune section"
        vide="Ce modèle n'a pas encore de section."
      />
    )
  }
  const fige = readOnly || !!section.archivedAt
  return (
    <CarteConteneur
      libelle={section.label}
      titre={
        <TexteModifiable
          valeur={section.label}
          onChange={fige ? undefined : (label) => onChange({ label })}
          libelleChamp="Libellé de la section"
          libelleBouton="Renommer la section"
        />
      }
      meta={
        <MetaDeSection
          section={section}
          questions={actives}
          readOnly={readOnly}
          onChange={onChange}
        />
      }
      actions={
        !readOnly && (
          <ActionsDeSection
            section={section}
            rang={sections.indexOf(section)}
            total={sections.length}
            onDeplacer={onDeplacer}
            onChange={onChange}
            onRetirer={onRetirer}
          />
        )
      }
      vide={messageVide(visibles.length, retirees)}
      pied={
        !fige &&
        !retirees && (
          <PiedAjouter onClick={onAjouter}>Ajouter une question</PiedAjouter>
        )
      }
    >
      {children}
    </CarteConteneur>
  )
}
