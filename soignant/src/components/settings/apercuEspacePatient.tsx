import { variablesEspacePatient } from '@etepea/ui/couleursEspacePatient'
import { Pastille } from '@etepea/ui/pastille'
import {
  CalendarDays,
  CalendarPlus,
  FileText,
  House,
  MapPin,
  Phone,
  Route,
  UserX,
} from 'lucide-react'
import type { CSSProperties } from 'react'

export type ApercuProps = {
  mode: 'telephone' | 'ordinateur'
  couleur: string | null
  logo: string | null
  etablissement: string
  service: string
  telephone: string | null
  horaires: string | null
}

const SECTIONS = [
  { label: 'Accueil', Icone: House },
  { label: 'Agenda', Icone: CalendarDays },
  { label: 'Parcours', Icone: Route },
  { label: 'Documents', Icone: FileText },
]

// L'image du service, sinon les initiales de l'établissement (comme dans l'app patient).
function Marque({
  logo,
  etablissement,
  className,
}: {
  logo: string | null
  etablissement: string
  className: string
}) {
  return logo ? (
    <img
      alt=""
      className={`shrink-0 rounded-md bg-white object-contain ${className}`}
      src={logo}
    />
  ) : (
    <Pastille className={className} id={etablissement} nom={etablissement} />
  )
}

function ProchaineSeance() {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-white p-2.5">
      <div className="flex items-center gap-2">
        <span className="flex size-9 shrink-0 flex-col items-center justify-center rounded-md bg-primary/10 font-bold text-primary leading-none">
          <span className="text-[8px] uppercase">jeu</span>
          <span className="text-[14px]">10</span>
        </span>
        <span className="flex min-w-0 flex-col leading-tight">
          <strong className="text-[11px]">10:00 – 11:15</strong>
          <span className="truncate text-[10px] text-text-light">
            Activité physique
          </span>
        </span>
      </div>
      <span className="flex items-center gap-1 text-[9px] text-text-light">
        <MapPin aria-hidden className="size-2.5" />
        Bâtiment B · Salle 1
      </span>
      <div className="grid grid-cols-2 gap-1.5">
        <span className="flex h-6 items-center justify-center gap-1 rounded-md bg-primary font-semibold text-[9px] text-white">
          <CalendarPlus aria-hidden className="size-2.5" />
          Calendrier
        </span>
        <span className="flex h-6 items-center justify-center gap-1 rounded-md border border-border font-semibold text-[9px] text-destructive">
          <UserX aria-hidden className="size-2.5" />
          Absent
        </span>
      </div>
    </div>
  )
}

function Contact({
  service,
  telephone,
  horaires,
}: Pick<ApercuProps, 'service' | 'telephone' | 'horaires'>) {
  if (!telephone) {
    return (
      <p className="rounded-lg border border-border border-dashed p-2 text-[9px] text-text-light">
        Sans numéro, le patient ne voit pas qui appeler.
      </p>
    )
  }
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-white p-2">
      <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Phone aria-hidden className="size-3" />
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <strong className="truncate text-[10px]">{service}</strong>
        <span className="text-[10px] text-primary">{telephone}</span>
        {horaires && (
          <span className="truncate text-[9px] text-text-light">
            {horaires}
          </span>
        )}
      </span>
    </div>
  )
}

function Telephone(props: ApercuProps) {
  return (
    <div className="mx-auto flex h-[440px] w-[220px] flex-col overflow-hidden rounded-[26px] border-[6px] border-foreground bg-[#f6f7f9]">
      <div className="flex items-center gap-2 border-border border-b bg-white px-2.5 py-2">
        <Marque
          className="size-6 text-[9px]"
          etablissement={props.etablissement}
          logo={props.logo}
        />
        <span className="flex min-w-0 flex-col leading-tight">
          <strong className="truncate text-[10px]">
            {props.etablissement}
          </strong>
          <span className="truncate text-[9px] text-text-light">
            {props.service}
          </span>
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2 overflow-hidden p-2.5">
        <strong className="text-[13px]">Bonjour Michel</strong>
        <ProchaineSeance />
        <Contact
          horaires={props.horaires}
          service={props.service}
          telephone={props.telephone}
        />
      </div>
      <div className="grid grid-cols-4 border-border border-t bg-white px-1 py-1">
        {SECTIONS.map(({ label, Icone }, rang) => (
          <span
            className={`flex flex-col items-center gap-0.5 rounded-md py-1 font-medium text-[8px] ${rang === 0 ? 'bg-primary/10 text-primary' : 'text-text-light'}`}
            key={label}
          >
            <Icone aria-hidden className="size-3" />
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}

function Ordinateur(props: ApercuProps) {
  return (
    <div className="flex h-[260px] w-full overflow-hidden rounded-lg border border-border bg-white">
      <div className="flex w-12 shrink-0 flex-col items-center gap-1.5 border-border border-r py-2">
        <Marque
          className="size-7 rounded-lg text-[10px]"
          etablissement={props.etablissement}
          logo={props.logo}
        />
        {SECTIONS.map(({ label, Icone }, rang) => (
          <span
            className={`flex w-10 flex-col items-center gap-0.5 rounded-md py-1 font-semibold text-[7px] ${rang === 0 ? 'bg-primary/10 text-primary' : 'text-text-light'}`}
            key={label}
          >
            <Icone aria-hidden className="size-3" />
            {label}
          </span>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
        <div className="flex items-start gap-2">
          <span className="flex flex-1 flex-col leading-tight">
            <strong className="text-[13px]">Bonjour Michel</strong>
            <span className="text-[9px] text-text-light">
              {props.etablissement}
            </span>
          </span>
          {props.telephone && (
            <span className="flex items-center gap-1 text-[9px] text-text-light">
              <Phone aria-hidden className="size-2.5" />
              <strong className="text-foreground">{props.telephone}</strong>
            </span>
          )}
        </div>
        <div className="flex max-w-[230px] flex-col gap-2">
          <ProchaineSeance />
          <Contact
            horaires={props.horaires}
            service={props.service}
            telephone={props.telephone}
          />
        </div>
      </div>
    </div>
  )
}

// Aperçu indicatif de l'application des patients, aux couleurs choisies (maquette 44b).
export function ApercuEspacePatient(props: ApercuProps) {
  return (
    <div
      aria-hidden
      className="pointer-events-none select-none text-foreground"
      data-testid="apercu-espace-patient"
      style={variablesEspacePatient(props.couleur) as CSSProperties}
    >
      {props.mode === 'telephone' ? (
        <Telephone {...props} />
      ) : (
        <Ordinateur {...props} />
      )}
    </div>
  )
}
