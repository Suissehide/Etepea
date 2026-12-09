import {
  createFileRoute,
  useLocation,
  useNavigate,
} from '@tanstack/react-router'
import { useState } from 'react'

import { AuthCard, AuthLayout } from '../../components/custom/authLayout.tsx'
import { Button } from '../../components/ui/button.tsx'
import { useAppForm } from '../../hooks/formConfig.tsx'
import { isApiError } from '../../libs/httpErrorHandler.ts'
import { PASSWORD_RULES, passwordError } from '../../libs/password.ts'
import { useConsumeAccessLink, useLogin } from '../../queries/useAuth.ts'

// Le jeton est un mot de passe à usage unique : il arrive dans le fragment de l'URL, part dans le corps
// du POST, jamais dans une URL d'API, une clé de cache, la console ni l'historique (access-link.test.tsx).
// Hors de `_authenticated` : atteignable sans session.
export const Route = createFileRoute('/auth/access-link')({
  component: AccessLinkPage,
})

// La consommation ne rend aucune session : la page enchaîne sur la connexion ordinaire avec le mot de passe saisi.
function AccessLinkPage() {
  const token = useLocation({ select: (location) => location.hash })
  const navigate = useNavigate()
  const consume = useConsumeAccessLink()
  const { loginMutation, isPending: isLoginPending } = useLogin()
  const [loginFailed, setLoginFailed] = useState(false)
  // Cinquième canal : entre la consommation réussie et la
  // connexion, `token` est purgé du fragment d'URL (voir plus bas) — le
  // composant se re-rend alors avec `token === ''`, ce qui retomberait sur
  // la branche « lien invalide » sans ce drapeau, pile pendant la fenêtre où
  // la connexion est en cours.
  const [consumedSuccessfully, setConsumedSuccessfully] = useState(false)

  const form = useAppForm({
    defaultValues: { password: '', confirmPassword: '' },
    validators: {
      onSubmit: ({ value }) => {
        if (value.password !== value.confirmPassword) {
          return {
            form: 'Les mots de passe ne correspondent pas',
            fields: {
              confirmPassword: 'Les mots de passe ne correspondent pas',
            },
          }
        }
        return undefined
      },
    },
    onSubmit: ({ value }) => {
      setLoginFailed(false)
      consume.consumeMutation(
        { token, password: value.password },
        {
          onSuccess: async ({ email }) => {
            setConsumedSuccessfully(true)
            // Retirer le jeton de l'historique avant la connexion : un retour arrière le réafficherait et une
            // nouvelle soumission rendrait 410.
            await navigate({ to: '/auth/access-link', replace: true })
            loginMutation(
              // L'adresse est celle du compte que le lien désigne, jamais une saisie :
              // une adresse tapée de travers connectait (ou échouait sur) un autre compte.
              { email, password: value.password },
              {
                onSuccess: async () => {
                  await navigate({ to: '/', replace: true })
                },
                onError: () => setLoginFailed(true),
              },
            )
          },
        },
      )
    },
  })

  // Aucun jeton dans l'URL : ne tente même pas d'appel — rien à consommer,
  // rien qui puisse fuir. Sauf si la consommation vient JUSTEMENT de
  // réussir (voir `consumedSuccessfully` ci-dessus) : la purge de l'URL
  // fait retomber `token` à la chaîne vide, ce n'est pas un lien invalide.
  if (!token && !consumedSuccessfully) {
    return (
      <Shell>
        <Message text="Ce lien est invalide. Demandez-en un autre à votre établissement, ou utilisez « Mot de passe oublié »." />
        <RetourConnexion />
      </Shell>
    )
  }

  // Le compte a bien consommé son jeton avec succès, mais la connexion
  // automatique qui suit a échoué (adresse mal recopiée, par exemple) : le
  // jeton est désormais BRÛLÉ (usage unique), le reformulaire ne doit pas
  // réapparaître — la seule issue est de se connecter normalement.
  if (loginFailed) {
    return (
      <Shell>
        <Message text="Votre mot de passe a bien été enregistré, mais la connexion automatique a échoué. Reconnectez-vous avec votre adresse et votre nouveau mot de passe." />
        <RetourConnexion />
      </Shell>
    )
  }

  if (consume.isError) {
    const status = isApiError(consume.error) ? consume.error.status : undefined
    // 410 (lien invalide ou expiré) et 401 (compte désactivé) sont deux
    // choses DIFFÉRENTES : le back ne brûle jamais le jeton dans le second
    // cas (`accessLink.domain.ts#consume`), et le message affiché ne doit
    // pas laisser croire que « demander un autre lien » réglerait un compte
    // désactivé.
    if (status === 410) {
      return (
        <Shell>
          <Message text="Ce lien n'est plus valable. Demandez-en un autre à votre établissement, ou utilisez « Mot de passe oublié »." />
          <RetourConnexion />
        </Shell>
      )
    }
    if (status === 401) {
      return (
        <Shell>
          <Message text="Ce compte est désactivé. Contactez un administrateur de votre établissement." />
          <RetourConnexion />
        </Shell>
      )
    }
    // Toute autre erreur (mot de passe trop court, panne réseau...) laisse
    // repasser par LE MÊME formulaire : rien ne prouve que le jeton a été
    // consommé (une erreur de validation du corps ne l'atteint même pas,
    // voir `access-link.router.ts`), une nouvelle tentative doit rester
    // possible.
  }

  return (
    <AuthLayout>
      <AuthCard>
        <h2 className="text-left w-full text-2xl font-bold mb-4">
          Choisissez votre mot de passe
        </h2>

        {consume.isError && (
          <p className="w-full text-sm text-destructive mb-2">
            {consume.error instanceof Error
              ? consume.error.message
              : 'Une erreur est survenue. Réessayez.'}
          </p>
        )}

        <form
          onSubmit={async (e) => {
            e.preventDefault()
            await form.handleSubmit()
          }}
          className="w-full flex flex-col gap-2"
        >
          <form.AppField
            name="password"
            validators={{
              // Même règle que le back (`passwordSchema`) : sans ce contrôle, l'écran
              // n'afficherait qu'un « une erreur est survenue » sans dire quoi corriger.
              onChange: ({ value }) => passwordError(value),
            }}
          >
            {(field) => <field.Password label="Nouveau mot de passe" />}
          </form.AppField>
          <p className="text-xs text-text-light -mt-1">{PASSWORD_RULES}</p>

          <form.AppField name="confirmPassword">
            {(field) => <field.Password label="Confirmer le mot de passe" />}
          </form.AppField>

          <Button
            type="submit"
            className="w-full mt-2"
            isLoading={consume.isPending || isLoginPending}
          >
            Définir le mot de passe et se connecter
          </Button>
        </form>
      </AuthCard>
    </AuthLayout>
  )
}

const Shell = ({ children }: { children: React.ReactNode }) => (
  <AuthLayout>
    <AuthCard className="gap-4 text-center">{children}</AuthCard>
  </AuthLayout>
)

const Message = ({ text }: { text: string }) => (
  <p className="text-text-dark">{text}</p>
)

const RetourConnexion = () => {
  const navigate = useNavigate()
  return (
    <Button variant="outline" onClick={() => navigate({ to: '/auth' })}>
      Aller à la connexion
    </Button>
  )
}
