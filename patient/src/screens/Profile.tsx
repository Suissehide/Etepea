import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { json, ME_KEY, type Me, post } from '../api'
import { navigate } from '../router'
import { Button, Card, ErrorText, Page } from '../ui'
import { ServiceContact } from './Home'
import { TermsText } from './Terms'

export const Profile = ({ me }: { me: Me }) => {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const [showTerms, setShowTerms] = useState(false)

  const leave = () => {
    queryClient.clear()
    queryClient.setQueryData(ME_KEY, undefined)
    navigate('/', true)
    queryClient.invalidateQueries({ queryKey: ME_KEY })
  }
  const signOut = useMutation({
    mutationFn: () => post('/auth/sign-out'),
    onSuccess: leave,
  })
  const renounce = useMutation({
    mutationFn: () => json('/me', { method: 'DELETE' }),
    onSuccess: leave,
  })

  return (
    <Page title="Mon profil">
      <Card>
        <p className="font-semibold text-lg">
          {me.firstName} {me.lastName}
        </p>
        <p className="text-muted-foreground">{me.maskedEmail}</p>
        <p className="mt-2">{me.establishmentName}</p>
      </Card>
      <ServiceContact me={me} />
      <Button onClick={() => setShowTerms((v) => !v)} variant="secondary">
        {showTerms ? 'Masquer les conditions' : "Conditions d'utilisation"}
      </Button>
      {showTerms && (
        <Card>
          <TermsText />
        </Card>
      )}
      <Button
        disabled={signOut.isPending}
        onClick={() => signOut.mutate()}
        variant="secondary"
      >
        Me déconnecter
      </Button>
      <ErrorText error={signOut.error ?? renounce.error} />
      {confirming ? (
        <Card className="flex flex-col gap-4 border-danger">
          <p>
            Votre espace sera fermé et vous ne pourrez plus vous y connecter.
            Votre suivi continue normalement. Votre équipe pourra vous inviter à
            nouveau si vous le demandez.
          </p>
          <Button
            disabled={renounce.isPending}
            onClick={() => renounce.mutate()}
            variant="danger"
          >
            Fermer mon espace
          </Button>
          <Button onClick={() => setConfirming(false)} variant="secondary">
            Annuler
          </Button>
        </Card>
      ) : (
        <button
          className="py-3 text-danger text-lg underline"
          onClick={() => setConfirming(true)}
          type="button"
        >
          Renoncer à mon espace patient
        </button>
      )}
    </Page>
  )
}
