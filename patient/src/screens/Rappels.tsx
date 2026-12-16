import { Card } from '@etepea/ui/card'
import { Switch } from '@etepea/ui/switch'
import { useToast } from '@etepea/ui/useToast'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Info } from 'lucide-react'
import type { ReactNode } from 'react'

import { json } from '../api'
import { currentSubscription, pushSupported, subscribe } from '../push'

type Reminders = { push: boolean; email: boolean; pushKey: string | null }

const REMINDERS_KEY = ['reminders']
const DEVICE_KEY = ['reminders', 'device']

const put = (path: string, body: unknown) =>
  json<Reminders>(path, { method: 'PUT', body: JSON.stringify(body) })

const Ligne = ({
  id,
  titre,
  aide,
  checked,
  disabled,
  onChange,
}: {
  id: string
  titre: string
  aide?: ReactNode
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}) => (
  <div className="flex items-center justify-between gap-4">
    <label className="flex min-w-0 flex-col" htmlFor={id}>
      <span className="font-semibold">{titre}</span>
      {aide && <span className="text-text-light">{aide}</span>}
    </label>
    <Switch
      checked={checked}
      disabled={disabled}
      id={id}
      onCheckedChange={onChange}
    />
  </div>
)

// Maquette 38g : notification la veille sur cet appareil, e-mail à défaut.
export const Rappels = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const reminders = useQuery({
    queryKey: REMINDERS_KEY,
    queryFn: () => json<Reminders>('/me/reminders'),
  })
  const device = useQuery({
    queryKey: DEVICE_KEY,
    queryFn: currentSubscription,
  })

  const save = useMutation({
    mutationFn: async (next: { push: boolean; email: boolean }) => {
      const pushKey = reminders.data?.pushKey
      const subscription = device.data
      if (next.push && !subscription && pushKey) {
        const created = await subscribe(pushKey)
        if (!created) {
          throw new Error(
            'Les notifications sont bloquées. Autorisez-les dans les réglages de votre navigateur.',
          )
        }
        await json('/me/push', { method: 'PUT', body: JSON.stringify(created) })
      }
      if (!next.push && subscription) {
        await json('/me/push', {
          method: 'DELETE',
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        })
        await subscription.unsubscribe()
      }
      return put('/me/reminders', next)
    },
    onSuccess: (data) => {
      queryClient.setQueryData(REMINDERS_KEY, data)
      queryClient.invalidateQueries({ queryKey: DEVICE_KEY })
    },
    onError: (error) =>
      toast({
        severity: 'error',
        title: 'Rappels non modifiés',
        message: error.message,
      }),
  })

  const data = reminders.data
  const canPush = pushSupported() && Boolean(data?.pushKey)
  const push = Boolean(data?.push && device.data)
  const email = Boolean(data?.email)

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="m-0 font-bold text-base confort:text-[19px]">Rappels</h2>
      <Ligne
        aide={
          canPush
            ? 'Sur cet appareil, à 18 h.'
            : 'Installez l’application sur l’écran d’accueil de votre téléphone pour la recevoir.'
        }
        checked={push}
        disabled={!(data && canPush) || save.isPending}
        id="rappel-notification"
        onChange={(value) => save.mutate({ push: value, email })}
        titre="Notification la veille d’une séance"
      />
      <Ligne
        aide="Quand aucune notification ne vous parvient."
        checked={email}
        disabled={!data || save.isPending}
        id="rappel-email"
        onChange={(value) => save.mutate({ push, email: value })}
        titre="Par e-mail"
      />
      {data && !(push || email) && (
        <p className="m-0 flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-text-light">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          Vous ne recevrez aucun rappel. Vos séances restent dans l’agenda.
        </p>
      )}
    </Card>
  )
}
