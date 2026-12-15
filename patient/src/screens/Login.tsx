import { Button } from '@etepea/ui/button'
import { Input } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import { Logo } from '@etepea/ui/logo'
import { useMutation } from '@tanstack/react-query'
import { Mail, Phone, UserRound } from 'lucide-react'
import { type FormEvent, type ReactNode, useState } from 'react'

import { post } from '../api'
import { ErrorText } from '../ui'

const PRO_URL = import.meta.env.VITE_PRO_URL as string | undefined

// Décor clair de l'espace patient : carrés bleu pâle qui flottent derrière une carte en
// verre dépoli. La page des soignants, elle, est bleu nuit : on ne confond pas les deux.
export const Decor = ({ children }: { children: ReactNode }) => (
  <div className="relative min-h-screen overflow-hidden bg-[#f8fafc]">
    <div
      aria-hidden="true"
      className="flotte absolute top-[200px] left-[-30%] sm:left-[-12%]"
    >
      <div className="h-[300px] w-[300px] rotate-[60deg] rounded-[4rem] bg-gradient-to-b from-blue-300 to-[#f8fafc] sm:h-[460px] sm:w-[460px] sm:rounded-[5rem]" />
    </div>
    <div
      aria-hidden="true"
      className="flotte absolute top-[-40px] right-[-30%] sm:top-[-80px] sm:right-[-12%]"
      style={{ animationDelay: '-1.7s' }}
    >
      <div className="h-[300px] w-[300px] rotate-[210deg] rounded-[4rem] bg-gradient-to-b from-blue-300 to-[#f8fafc] sm:h-[460px] sm:w-[460px] sm:rounded-[5rem]" />
    </div>

    <header className="relative flex justify-center px-5 pt-7 sm:justify-start sm:px-10">
      <Logo className="font-bold text-[22px] text-foreground" />
    </header>
    <main className="relative mx-auto flex w-full max-w-[520px] flex-col px-4 pt-6 pb-12 sm:pt-16">
      <div className="flex flex-col gap-5 rounded-[20px] border border-gray-100 bg-slate-100/45 px-5 py-6 backdrop-blur-sm sm:px-10 sm:py-9">
        {children}
      </div>
    </main>
  </div>
)

export const Login = ({ notice }: { notice?: string }) => {
  const [email, setEmail] = useState('')
  const send = useMutation({
    mutationFn: () => post('/auth/request', { email: email.trim() }),
    meta: { inline: true },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    send.mutate()
  }

  if (send.isSuccess) {
    return (
      <Decor>
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Mail aria-hidden="true" className="h-10 w-10" />
          </span>
          <h1 className="font-bold text-2xl">Regardez vos e-mails</h1>
          <p>
            Si cette adresse correspond à un espace patient, vous allez recevoir
            un lien de connexion. Il reste valable une semaine.
          </p>
          <p className="text-text-light">
            Pensez à regarder dans vos courriers indésirables.
          </p>
        </div>
        <Button onClick={() => send.reset()} variant="gradient">
          Changer d'adresse
        </Button>
      </Decor>
    )
  }

  return (
    <Decor>
      <div className="flex flex-col gap-1.5">
        <p className="flex items-center gap-1.5 font-semibold text-primary text-sm">
          <UserRound aria-hidden="true" className="h-4 w-4" />
          Espace patient
        </p>
        <h1 className="font-bold text-[26px] leading-tight">
          Bonjour,
          <br />
          connectez-vous à votre espace
        </h1>
      </div>
      {notice && (
        <p className="rounded-xl border border-a-saisir/50 bg-a-saisir-fond text-a-saisir-texte p-4">
          {notice}
        </p>
      )}
      <p>
        Indiquez l'adresse e-mail donnée à votre équipe de soins. Nous vous
        envoyons un lien : pas de mot de passe à retenir.
      </p>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Votre adresse e-mail</Label>
          <Input
            autoComplete="email"
            id="email"
            inputMode="email"
            onChange={(e) => setEmail(e.target.value)}
            required
            type="email"
            value={email}
          />
        </div>
        <ErrorText
          error={
            send.error &&
            new Error("L'envoi n'a pas fonctionné. Réessayez dans une minute.")
          }
        />
        <Button isLoading={send.isPending} type="submit">
          <Mail aria-hidden="true" className="h-5 w-5" />
          Recevoir mon lien
          <span className="hidden sm:inline"> de connexion</span>
        </Button>
      </form>
      <p className="flex items-center gap-3 rounded-xl border border-border bg-white p-4 text-[15px]">
        <Phone aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" />
        Besoin d'aide ? Appelez le secrétariat de votre service.
      </p>
      {PRO_URL && (
        <p className="text-center text-text-light text-[15px]">
          Vous êtes soignant ?{' '}
          <a className="font-semibold text-primary underline" href={PRO_URL}>
            Connexion professionnelle
          </a>
        </p>
      )}
    </Decor>
  )
}
