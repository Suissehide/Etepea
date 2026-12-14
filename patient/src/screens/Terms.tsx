import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ME_KEY, type Me, post } from '../api'
import { Button, Card, ErrorText, Page } from '../ui'

// À relever dès que le texte change : chaque patient l'accepte à nouveau.
export const TERMS_VERSION = '1'

export const TermsText = () => (
  <div className="flex flex-col gap-3">
    <p>
      Cet espace vous permet de consulter vos prochaines séances, de signaler
      une absence et de lire les documents que votre équipe de soins partage
      avec vous.
    </p>
    <p>Il ne remplace pas votre équipe : en cas d'urgence, appelez le 15.</p>
    <p>
      Vos données restent hébergées par votre établissement de soins. Chaque
      connexion et chaque document ouvert sont enregistrés, et votre équipe peut
      consulter ce journal.
    </p>
    <p>
      Vous pouvez renoncer à cet espace à tout moment depuis votre profil. Votre
      suivi continue normalement.
    </p>
  </div>
)

export const Terms = () => {
  const [checked, setChecked] = useState(false)
  const queryClient = useQueryClient()
  const accept = useMutation({
    mutationFn: () => post<Me>('/me/terms', { version: TERMS_VERSION }),
    onSuccess: (me) => queryClient.setQueryData(ME_KEY, me),
  })

  return (
    <Page title="Avant de commencer">
      <Card>
        <TermsText />
      </Card>
      <label className="flex items-start gap-3 text-lg">
        <input
          checked={checked}
          className="mt-1 size-6 shrink-0 accent-primary"
          onChange={(e) => setChecked(e.target.checked)}
          type="checkbox"
        />
        J'ai lu ces conditions et je les accepte
      </label>
      <ErrorText error={accept.error} />
      <Button
        disabled={!checked || accept.isPending}
        onClick={() => accept.mutate()}
      >
        Accéder à mon espace
      </Button>
    </Page>
  )
}
