import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useRef, useState } from 'react'

import { ApiError, type LoginStart, ME_KEY, type Me, post } from '../api'
import { navigate } from '../router'
import { Button, Card, ErrorText, inputClass, Loading, Page } from '../ui'
import { Login } from './Login'

const TOKEN_KEY = 'etepea-link'

// Le jeton arrive dans le fragment : jamais envoyé au serveur, retiré de la barre d'adresse.
const readToken = () => {
  const fromHash = window.location.hash.slice(1)
  if (fromHash) {
    sessionStorage.setItem(TOKEN_KEY, fromHash)
    window.history.replaceState(null, '', '/i')
  }
  return sessionStorage.getItem(TOKEN_KEY)
}

const codeMessage = (error: unknown) => {
  if (!(error instanceof ApiError)) return 'Une erreur est survenue.'
  if (error.message === 'Invalid code')
    return "Ce code n'est pas le bon. Vérifiez le dernier e-mail reçu."
  if (error.status === 429) return 'Trop d’essais. Patientez une minute.'
  return 'Ce code n’est plus valable. Demandez un nouveau lien.'
}

export const Invitation = () => {
  const [token] = useState(readToken)
  const [code, setCode] = useState('')
  const queryClient = useQueryClient()

  const start = useMutation({
    mutationFn: () => post<LoginStart>('/auth/link', { token }),
  })
  const verify = useMutation({
    mutationFn: () => post<Me>('/auth/code', { token, code }),
    onSuccess: (me) => {
      sessionStorage.removeItem(TOKEN_KEY)
      queryClient.setQueryData(ME_KEY, me)
      navigate('/', true)
    },
  })

  const { mutate } = start
  // Un seul envoi de code, même si l'effet est rejoué.
  const sent = useRef(false)
  useEffect(() => {
    if (token && !sent.current) {
      sent.current = true
      mutate()
    }
  }, [token, mutate])

  const expired =
    verify.error instanceof ApiError &&
    verify.error.message !== 'Invalid code' &&
    verify.error.status === 401
  if (!token || start.isError || expired) {
    return (
      <Login notice="Ce lien n'est plus valable. Demandez-en un nouveau ci-dessous." />
    )
  }
  if (!start.data)
    return (
      <Page title="Connexion">
        <Loading />
      </Page>
    )

  const { maskedEmail, establishmentName, service } = start.data
  const submit = (e: FormEvent) => {
    e.preventDefault()
    verify.mutate()
  }

  return (
    <Page eyebrow="Espace patient" title="Votre code de connexion">
      <Card className="bg-primary-soft">
        <p className="font-semibold">{service?.name ?? establishmentName}</p>
        {service && (
          <p className="text-muted-foreground">{establishmentName}</p>
        )}
      </Card>
      <p>
        Nous venons d'envoyer un code à 6 chiffres à{' '}
        <strong>{maskedEmail}</strong>. Il reste valable 10 minutes.
      </p>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <label className="flex flex-col gap-2 font-medium">
          Code reçu
          <input
            autoComplete="one-time-code"
            className={`${inputClass} text-center text-2xl tracking-[0.5em]`}
            inputMode="numeric"
            maxLength={6}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            pattern="\d{6}"
            required
            value={code}
          />
        </label>
        <ErrorText
          error={verify.error && new Error(codeMessage(verify.error))}
        />
        <Button disabled={code.length !== 6 || verify.isPending} type="submit">
          Me connecter
        </Button>
      </form>
      <Button
        disabled={start.isPending}
        onClick={() => mutate()}
        variant="secondary"
      >
        Recevoir un nouveau code
      </Button>
    </Page>
  )
}
