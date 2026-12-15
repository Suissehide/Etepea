import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'

import { post } from '../api'
import { Button, Card, ErrorText, inputClass, Page } from '../ui'

const PRO_URL = import.meta.env.VITE_PRO_URL as string | undefined

export const Login = ({ notice }: { notice?: string }) => {
  const [email, setEmail] = useState('')
  const send = useMutation({
    mutationFn: () => post('/auth/request', { email: email.trim() }),
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    send.mutate()
  }

  if (send.isSuccess) {
    return (
      <Page eyebrow="Espace patient" title="Regardez vos e-mails">
        <Card>
          <p>
            Si cette adresse correspond à un espace patient, vous allez recevoir
            un lien de connexion. Il reste valable une heure.
          </p>
          <p className="mt-3 text-muted-foreground">
            Pensez à regarder dans vos courriers indésirables.
          </p>
        </Card>
        <Button onClick={() => send.reset()} variant="secondary">
          Changer d'adresse
        </Button>
      </Page>
    )
  }

  return (
    <Page eyebrow="Espace patient" title="Connexion patient">
      {notice && <Card className="border-warning bg-amber-50">{notice}</Card>}
      <p>
        Indiquez l'adresse e-mail donnée à votre équipe de soins. Nous vous
        enverrons un lien pour vous connecter.
      </p>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <label className="flex flex-col gap-2 font-medium">
          Adresse e-mail
          <input
            autoComplete="email"
            className={inputClass}
            inputMode="email"
            onChange={(e) => setEmail(e.target.value)}
            required
            type="email"
            value={email}
          />
        </label>
        <ErrorText
          error={
            send.error &&
            new Error("L'envoi n'a pas fonctionné. Réessayez dans une minute.")
          }
        />
        <Button disabled={send.isPending} type="submit">
          Recevoir mon lien
        </Button>
      </form>
      {PRO_URL && (
        <p className="border-border border-t pt-5 text-center text-muted-foreground">
          Vous êtes soignant ?{' '}
          <a className="font-medium text-primary underline" href={PRO_URL}>
            Connexion des équipes de soins
          </a>
        </p>
      )}
    </Page>
  )
}
