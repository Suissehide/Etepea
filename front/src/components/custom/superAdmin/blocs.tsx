import type { ReactNode } from 'react'

// Briques des écrans super-admin (maquettes 33a et 33e) : un chiffre en carte, un encart titré.

export function Chiffre({
  titre,
  valeur,
  detail,
  ambre = false,
}: {
  titre: string
  valeur: ReactNode
  detail?: ReactNode
  ambre?: boolean
}) {
  return (
    <div
      className={`flex-1 min-w-[10rem] rounded-lg border px-4 py-3 ${
        ambre
          ? 'border-a-saisir bg-a-saisir-fond text-a-saisir-texte'
          : 'border-border text-text-light'
      }`}
    >
      <p className="text-xs font-semibold">{titre}</p>
      <p className="text-2xl font-bold text-text-dark">{valeur}</p>
      <p className="text-xs">{detail || ' '}</p>
    </div>
  )
}

export function Encart({
  titre,
  lien,
  children,
}: {
  titre: string
  lien?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-2 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-text-dark">{titre}</h2>
        {lien}
      </div>
      {children}
    </section>
  )
}

export const nomComplet = (personne: {
  firstName: string | null
  lastName: string | null
  email: string
}) =>
  [personne.firstName, personne.lastName].filter(Boolean).join(' ') ||
  personne.email
