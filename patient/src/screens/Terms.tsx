import { Button } from '@etepea/ui/button'
import { Card } from '@etepea/ui/card'
import { CaseACocher } from '@etepea/ui/caseACocher'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ME_KEY, type Me, post } from '../api'
import { Ecran, ErrorText } from '../ui'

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
    <div className="mx-auto max-w-2xl px-4 pt-8 pb-12">
      <Ecran surtitre="Espace patient" titre="Avant de commencer">
        <Card>
          <TermsText />
        </Card>
        <CaseACocher coche={checked} onChange={() => setChecked((v) => !v)}>
          <span className="pt-0.5">
            J'ai lu ces conditions et je les accepte
          </span>
        </CaseACocher>
        <ErrorText error={accept.error} />
        <Button
          disabled={!checked}
          isLoading={accept.isPending}
          onClick={() => accept.mutate()}
        >
          Accéder à mon espace
        </Button>
      </Ecran>
    </div>
  )
}
