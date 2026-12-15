import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowRight, ShieldCheck, Stethoscope } from 'lucide-react'

import { AuthCard, AuthLayout } from '../../components/custom/authLayout.tsx'
import { Button } from '../../components/ui/button.tsx'
import { Surtitre } from '../../components/ui/surtitre.tsx'
import { useAppForm } from '../../hooks/formConfig.tsx'
import { useLogin } from '../../queries/useAuth.ts'

// Sans adresse configurée, pas de lien : mieux qu'un lien vers un espace qui n'existe pas.
const PATIENT_URL = import.meta.env.VITE_PATIENT_URL as string | undefined

export const Route = createFileRoute('/auth/')({
  component: Index,
})

function Index() {
  const navigate = useNavigate()

  const { loginMutation, isPending: isLoginPending } = useLogin()
  // Form de connexion
  const loginForm = useAppForm({
    defaultValues: {
      email: '',
      password: '',
      remember: false,
    },
    onSubmit: ({ value }) => {
      loginMutation(
        {
          email: value.email,
          password: value.password,
          remember: value.remember,
        },
        {
          onSuccess: async () => {
            const redirect = new URLSearchParams(window.location.search).get(
              'redirect',
            )
            // `/dashboard` a demenage sous /e/:establishmentId/s/:serviceId ;
            // `/` redirige vers le tableau de bord du
            // contexte par defaut sans avoir a le connaitre ici.
            await navigate({ to: redirect || '/' })
          },
        },
      )
    },
  })

  return (
    <AuthLayout>
      <AuthCard className="items-stretch gap-5">
        <div className="flex flex-col gap-1.5">
          <Surtitre className="flex items-center gap-1.5 text-primary">
            <Stethoscope aria-hidden="true" className="h-3.5 w-3.5" />
            Espace professionnel
          </Surtitre>
          <h2 className="m-0 text-2xl font-bold text-foreground">
            Connexion des équipes de soins
          </h2>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault()
            await loginForm.handleSubmit()
          }}
          className="w-full flex flex-col gap-2"
        >
          <loginForm.AppField name="email">
            {(field) => (
              <field.Input type="email" label="E-mail professionnel" />
            )}
          </loginForm.AppField>

          <loginForm.AppField name="password">
            {(field) => <field.Password label="Mot de passe" />}
          </loginForm.AppField>

          <div className="-mt-1 flex w-full items-center justify-between gap-3">
            <loginForm.Field name="remember">
              {(field) => (
                <label className="flex cursor-pointer items-center gap-2 text-sm text-text-dark">
                  <input
                    type="checkbox"
                    checked={field.state.value}
                    onChange={(e) => field.handleChange(e.target.checked)}
                    className="h-4 w-4 cursor-pointer accent-primary"
                  />
                  Rester connecté
                </label>
              )}
            </loginForm.Field>
            <button
              type="button"
              onClick={() => navigate({ to: '/auth/forgot-password' })}
              className="cursor-pointer text-sm text-text-light hover:underline"
            >
              Mot de passe oublié ?
            </button>
          </div>

          <Button
            type="submit"
            className="w-full mt-2"
            disabled={isLoginPending}
          >
            {isLoginPending ? 'Connexion...' : 'Se connecter'}
          </Button>
        </form>

        <p className="m-0 flex items-start gap-2 text-[13px] leading-snug text-text-light">
          <ShieldCheck
            aria-hidden="true"
            className="mt-px h-4 w-4 shrink-0 text-[#94a3b8]"
          />
          Accès sur invitation de votre établissement.
        </p>
        {PATIENT_URL && (
          <p className="m-0 border-t border-border pt-4 text-sm text-text-light">
            Vous êtes patient ?{' '}
            <a
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
              href={PATIENT_URL}
            >
              Aller à l'espace patient
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </a>
          </p>
        )}
      </AuthCard>
    </AuthLayout>
  )
}
