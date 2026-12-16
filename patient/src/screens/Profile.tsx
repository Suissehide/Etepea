import { Button } from '@etepea/ui/button'
import { Card } from '@etepea/ui/card'
import { PopupTeteIcone } from '@etepea/ui/pastilleIcone'
import { Popup, PopupBody, PopupContent, PopupFooter } from '@etepea/ui/popup'
import { useToast } from '@etepea/ui/useToast'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileText, LogOut, TriangleAlert } from 'lucide-react'
import { useState } from 'react'

import { json, ME_KEY, type Me, post } from '../api'
import { navigate } from '../router'
import { Ecran } from '../ui'
import { ServiceContact } from './Home'
import { TermsText } from './Terms'

const Renoncer = ({
  onConfirm,
  pending,
}: {
  onConfirm: () => void
  pending: boolean
}) => {
  const [open, setOpen] = useState(false)
  return (
    <Popup modal onOpenChange={setOpen} open={open}>
      <Button
        className="self-start px-0 text-red-700 confort:px-0"
        onClick={() => setOpen(true)}
        variant="link"
      >
        Renoncer à mon espace patient
      </Button>
      <PopupContent aria-describedby={undefined}>
        <PopupTeteIcone
          icone={TriangleAlert}
          titre="Fermer mon espace ?"
          ton="danger"
        />
        <PopupBody>
          <p className="m-0">
            Vous ne pourrez plus vous y connecter. Votre suivi continue
            normalement, et votre équipe pourra vous inviter à nouveau si vous
            le demandez.
          </p>
        </PopupBody>
        <PopupFooter>
          <Button onClick={() => setOpen(false)} variant="ghost">
            Annuler
          </Button>
          <Button isLoading={pending} onClick={onConfirm} variant="destructive">
            Fermer mon espace
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}

export const Profile = ({ me }: { me: Me }) => {
  const queryClient = useQueryClient()
  const [showTerms, setShowTerms] = useState(false)

  const { toast } = useToast()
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
    onSuccess: () => {
      leave()
      toast({ severity: 'success', title: 'Votre espace patient est fermé' })
    },
  })

  return (
    <Ecran titre="Mon profil">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card className="flex items-center gap-4">
            <span className="flex size-11 confort:size-14 shrink-0 items-center justify-center rounded-full bg-primary/10 font-bold text-base confort:text-[19px] text-primary">
              {`${me.firstName[0] ?? ''}${me.lastName[0] ?? ''}`.toUpperCase()}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="font-bold text-base confort:text-[19px]">
                {me.firstName} {me.lastName}
              </span>
              <span className="truncate text-text-light">{me.maskedEmail}</span>
              <span className="text-[13px] confort:text-[15px] text-text-light">
                {me.establishmentName}
              </span>
            </span>
          </Card>
          {me.services.map((s) => (
            <ServiceContact key={s.id} service={s} />
          ))}
        </div>
        <div className="flex flex-col gap-3">
          <Button onClick={() => setShowTerms((v) => !v)} variant="gradient">
            <FileText aria-hidden className="size-5" />
            {showTerms ? 'Masquer les conditions' : "Conditions d'utilisation"}
          </Button>
          {showTerms && (
            <Card>
              <TermsText />
            </Card>
          )}
          <Button
            isLoading={signOut.isPending}
            onClick={() => signOut.mutate()}
            variant="gradient"
          >
            <LogOut aria-hidden className="size-5" />
            Me déconnecter
          </Button>
          <Renoncer
            onConfirm={() => renounce.mutate()}
            pending={renounce.isPending}
          />
        </div>
      </div>
    </Ecran>
  )
}
