import { Card } from '@etepea/ui/card'
import { Tag } from '@etepea/ui/tag'
import {
  CalendarDays,
  FileText,
  type LucideIcon,
  Route,
  Target,
} from 'lucide-react'
import type { ReactNode } from 'react'

// Pages vides d'un nouveau patient (maquettes 38h à 38k) : dire ce qui va venir plutôt qu'une page blanche.

const Halo = ({
  icone: Icone,
  petit = false,
}: {
  icone: LucideIcon
  petit?: boolean
}) => (
  <span
    className={`flex shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary ${petit ? 'size-12' : 'size-14 confort:size-16'}`}
  >
    <Icone aria-hidden className={petit ? 'size-6' : 'size-7'} />
  </span>
)

export const PageVide = ({
  icone,
  titre,
  children,
  suite,
}: {
  icone: LucideIcon
  titre: string
  children: ReactNode
  suite?: ReactNode
}) => (
  <Card className="flex flex-col items-center gap-3 px-6 py-10 text-center md:min-h-[360px] md:justify-center">
    <Halo icone={icone} />
    <h2 className="m-0 font-bold text-lg confort:text-[22px]">{titre}</h2>
    <p className="m-0 max-w-lg text-text-light">{children}</p>
    {suite}
  </Card>
)

const ETAPES = [
  [
    'Le service vous inscrit à un programme',
    'Vous le retrouverez dans « Mon parcours ».',
  ],
  ['Vos séances arrivent dans l’agenda', 'Avec l’heure et la salle.'],
  [
    'Vous signalez une absence en un clic',
    'Depuis la séance, si vous ne pouvez pas venir.',
  ],
] as const

// Accueil sans séance : les trois étapes qui vont suivre.
export const ProgrammeSePrepare = () => (
  <Card className="flex flex-col gap-1">
    <div className="mb-2 flex items-center gap-4">
      <Halo icone={CalendarDays} petit />
      <div className="flex flex-col">
        <h2 className="m-0 font-bold text-lg confort:text-[22px]">
          Votre programme se prépare
        </h2>
        <p className="m-0 text-text-light">
          Aucune séance n’est encore prévue. Voici ce qui va se passer.
        </p>
      </div>
    </div>
    <ol className="m-0 flex list-none flex-col p-0">
      {ETAPES.map(([titre, detail], i) => (
        <li
          className="flex items-start gap-3.5 border-border border-t py-3"
          key={titre}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">
            {i + 1}
          </span>
          <span className="flex flex-col">
            <strong>{titre}</strong>
            <span className="text-[13px] text-text-light confort:text-[15px]">
              {detail}
            </span>
          </span>
        </li>
      ))}
    </ol>
  </Card>
)

const Apercu = ({
  icone: Icone,
  titre,
  detail,
}: {
  icone: LucideIcon
  titre: string
  detail: string
}) => (
  <div className="flex flex-1 items-start gap-2.5 rounded-xl border border-border border-dashed px-4 py-3 text-left">
    <Icone aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
    <span className="flex flex-col">
      <strong>{titre}</strong>
      <span className="text-[13px] text-text-light confort:text-[15px]">
        {detail}
      </span>
    </span>
  </div>
)

export const AgendaVide = () => (
  <PageVide icone={CalendarDays} titre="Aucune séance prévue">
    Dès que l’équipe planifie vos séances, elles apparaissent ici, semaine par
    semaine.
  </PageVide>
)

export const ParcoursVide = () => (
  <PageVide
    icone={Target}
    suite={
      <div className="mt-2 flex w-full max-w-xl flex-col gap-3 md:flex-row">
        <Apercu
          detail="Ceux faits et ceux à venir"
          icone={Route}
          titre="Mes ateliers"
        />
        <Apercu
          detail="Fixés avec l’équipe lors du bilan"
          icone={Target}
          titre="Mes objectifs"
        />
      </div>
    }
    titre="Votre parcours n’a pas encore commencé"
  >
    Après votre premier entretien, l’équipe vous inscrit à un programme. Vous
    suivrez ici votre avancement.
  </PageVide>
)

export const DocumentsVides = () => (
  <PageVide
    icone={FileText}
    suite={
      <div className="mt-1 flex flex-wrap justify-center gap-2">
        {['Mon programme', 'Bilans', 'Consignes de séance'].map((t) => (
          <Tag key={t} ton="info">
            {t}
          </Tag>
        ))}
      </div>
    }
    titre="Aucun document pour le moment"
  >
    Votre programme, vos bilans et les fiches remises par l’équipe arriveront
    ici.
  </PageVide>
)
