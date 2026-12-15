import { Button } from '@etepea/ui/button'
import { CodeInput } from '@etepea/ui/codeInput'
import { EtatVide } from '@etepea/ui/etatVide'
import { Pastille } from '@etepea/ui/pastille'
import { useToast } from '@etepea/ui/useToast'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useRef, useState } from 'react'

import { ApiError, type LoginStart, ME_KEY, type Me, post } from '../api'
import { navigate } from '../router'
import { ErrorText } from '../ui'
import { Decor, Login } from './Login'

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
  if (!(error instanceof ApiError)) {
    return 'Une erreur est survenue.'
  }
  if (error.message === 'Invalid code') {
    return "Ce code n'est pas le bon. Vérifiez le dernier e-mail reçu."
  }
  if (error.status === 429) {
    return 'Trop d’essais. Patientez une minute.'
  }
  return 'Ce code n’est plus valable. Demandez un nouveau lien.'
}

export const Invitation = () => {
  const [token] = useState(readToken)
  const [code, setCode] = useState('')
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const start = useMutation({
    mutationFn: () => post<LoginStart>('/auth/link', { token }),
    meta: { inline: true },
  })
  const verify = useMutation({
    mutationFn: (value: string) =>
      post<Me>('/auth/code', { token, code: value }),
    meta: { inline: true },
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
  if (!start.data) {
    return (
      <Decor>
        <EtatVide>Envoi de votre code…</EtatVide>
      </Decor>
    )
  }

  const { maskedEmail, establishmentName, service } = start.data
  // Le code complet part tout seul : rien à chercher sur l'écran.
  const change = (value: string) => {
    setCode(value)
    if (value.length === 6) {
      verify.mutate(value)
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    verify.mutate(code)
  }

  return (
    <Decor>
      <div className="flex items-center gap-3">
        <Pastille id={establishmentName} nom={establishmentName} />
        <p className="m-0 flex flex-col leading-tight">
          <strong>{establishmentName}</strong>
          <span className="text-[15px] text-text-light">
            {service?.name ?? 'Espace patient'}
          </span>
        </p>
      </div>
      <h1 className="m-0 font-bold text-[26px]">Se connecter</h1>
      <p className="m-0">
        Nous venons d'envoyer un code à <strong>{maskedEmail}</strong>. Il reste
        valable 10 minutes.
      </p>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="m-0 font-semibold text-[15px]">Code à 6 chiffres</p>
        <CodeInput
          disabled={verify.isPending}
          label="Code à 6 chiffres"
          onChange={change}
          value={code}
        />
        <p className="m-0 text-[15px] text-text-light">
          Le code se colle aussi d'un coup depuis le message.
        </p>
        <ErrorText
          error={verify.error && new Error(codeMessage(verify.error))}
        />
        <Button
          disabled={code.length !== 6}
          isLoading={verify.isPending}
          type="submit"
        >
          Se connecter
        </Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[15px]">
        <Button
          disabled={start.isPending}
          onClick={() => {
            setCode('')
            mutate(undefined, {
              onSuccess: () =>
                toast({ severity: 'success', title: 'Nouveau code envoyé' }),
            })
          }}
          className="h-auto px-0 confort:h-auto confort:px-0"
          variant="link"
        >
          Renvoyer le code
        </Button>
        {service?.phone && (
          <span className="text-text-light">Aide : {service.phone}</span>
        )}
      </div>
    </Decor>
  )
}
