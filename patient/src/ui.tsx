import type { ButtonHTMLAttributes, ReactNode } from 'react'

import { navigate } from './router'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger'
}

const VARIANTS = {
  primary: 'bg-primary text-white active:bg-primary-dark disabled:opacity-50',
  secondary: 'border-2 border-border bg-white text-foreground active:bg-muted',
  danger: 'border-2 border-danger bg-white text-danger active:bg-red-50',
}

export const Button = ({
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) => (
  <button
    className={`min-h-[54px] w-full rounded-xl px-5 text-lg font-semibold ${VARIANTS[variant]} ${className}`}
    type={type}
    {...props}
  />
)

export const Page = ({
  title,
  eyebrow,
  back,
  children,
}: {
  title: string
  eyebrow?: string
  back?: string
  children: ReactNode
}) => (
  <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-5 pt-6 pb-28">
    {back && (
      <button
        className="-ml-1 self-start py-2 text-primary text-lg"
        onClick={() => navigate(back)}
        type="button"
      >
        ‹ Retour
      </button>
    )}
    {eyebrow && (
      <p className="-mb-3 font-semibold text-primary text-sm uppercase tracking-wider">
        {eyebrow}
      </p>
    )}
    <h1 className="font-bold text-2xl">{title}</h1>
    {children}
  </main>
)

export const Card = ({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) => (
  <section
    className={`rounded-2xl border border-border bg-white p-5 ${className}`}
  >
    {children}
  </section>
)

export const ErrorText = ({ error }: { error: unknown }) =>
  error ? (
    <p className="text-danger" role="alert">
      {error instanceof Error ? error.message : 'Une erreur est survenue.'}
    </p>
  ) : null

export const Loading = () => (
  <p className="text-muted-foreground">Chargement…</p>
)

export const inputClass =
  'min-h-[54px] rounded-xl border-2 border-border px-4 text-lg font-normal outline-none focus:border-primary'
