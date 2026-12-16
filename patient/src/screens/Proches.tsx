import { Button } from '@etepea/ui/button'
import { CaseACocher } from '@etepea/ui/caseACocher'
import { Input } from '@etepea/ui/input'
import { Label } from '@etepea/ui/label'
import { PopupTeteIcone } from '@etepea/ui/pastilleIcone'
import { Popup, PopupBody, PopupContent, PopupFooter } from '@etepea/ui/popup'
import { useToast } from '@etepea/ui/useToast'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { type FormEvent, useState } from 'react'

import { ApiError, json, type Proche, post, type ScopeProche } from '../api'
import { realDate } from '../dates'
import { Bloc, ErrorText } from '../ui'

const PROCHES_KEY = ['proches']

const DROITS: { scope: ScopeProche; label: string }[] = [
  { scope: 'agenda', label: 'Voit mon agenda' },
  { scope: 'documents', label: 'Voit mes documents' },
  { scope: 'absence', label: 'Peut prévenir d’une absence' },
]

// Prévenir d'une absence suppose de voir l'agenda ; au moins un droit reste coché.
const basculer = (scopes: ScopeProche[], scope: ScopeProche) => {
  if (!scopes.includes(scope)) {
    return scope === 'absence' && !scopes.includes('agenda')
      ? [...scopes, 'agenda' as const, scope]
      : [...scopes, scope]
  }
  const reste = scopes.filter(
    (s) => s !== scope && !(scope === 'agenda' && s === 'absence'),
  )
  return reste.length > 0 ? reste : scopes
}

const Droits = ({
  scopes,
  onToggle,
  disabled,
}: {
  scopes: ScopeProche[]
  onToggle: (scope: ScopeProche) => void
  disabled?: boolean
}) => (
  <div className="flex flex-col gap-2.5">
    {DROITS.map(({ scope, label }) => (
      <CaseACocher
        coche={scopes.includes(scope)}
        disabled={disabled}
        key={scope}
        onChange={() => onToggle(scope)}
      >
        {label}
      </CaseACocher>
    ))}
  </div>
)

const etat = (p: Proche) =>
  p.lastLoginAt
    ? `connecté le ${realDate(p.lastLoginAt)}`
    : 'invitation envoyée'

const UnProche = ({ proche }: { proche: Proche }) => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const maj = (data: Proche[]) => queryClient.setQueryData(PROCHES_KEY, data)
  const droits = useMutation({
    mutationFn: (scopes: ScopeProche[]) =>
      json<Proche[]>(`/proches/${proche.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ scopes }),
      }),
    onSuccess: maj,
  })
  const retrait = useMutation({
    mutationFn: () =>
      json<Proche[]>(`/proches/${proche.id}`, { method: 'DELETE' }),
    onSuccess: (data) => {
      maj(data)
      toast({
        severity: 'success',
        title: `${proche.name} n’a plus accès à votre espace`,
      })
    },
  })
  const scopes = droits.isPending ? (droits.variables ?? []) : proche.scopes

  return (
    <li className="flex flex-col gap-3 border-border border-t pt-3 first:border-t-0 first:pt-0">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-bold text-primary text-sm confort:size-12"
        >
          {proche.name
            .split(/\s+/)
            .slice(0, 2)
            .map((m) => m[0])
            .join('')
            .toUpperCase()}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">{proche.name}</span>
          <span className="text-text-light">
            {[proche.relation, etat(proche)].filter(Boolean).join(' · ')}
          </span>
        </span>
      </div>
      <Droits
        disabled={retrait.isPending}
        onToggle={(scope) => droits.mutate(basculer(scopes, scope))}
        scopes={scopes}
      />
      <ErrorText error={droits.error ?? retrait.error} />
      <Button
        aria-label={`Retirer l’accès de ${proche.name}`}
        className="self-start"
        isLoading={retrait.isPending}
        onClick={() => retrait.mutate()}
        variant="destructive-outline"
      >
        Retirer l’accès
      </Button>
    </li>
  )
}

const messageInvitation = (error: unknown) =>
  error instanceof ApiError && error.status === 409
    ? 'Vous avez déjà invité cinq proches. Retirez-en un pour en inviter un autre.'
    : error

const Inviter = () => {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [relation, setRelation] = useState('')
  const [email, setEmail] = useState('')
  const [scopes, setScopes] = useState<ScopeProche[]>(['agenda', 'absence'])
  const invite = useMutation({
    meta: { inline: true },
    mutationFn: () =>
      post<Proche[]>('/proches', {
        name: name.trim(),
        relation: relation.trim() || null,
        email: email.trim(),
        scopes,
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(PROCHES_KEY, data)
      setOpen(false)
      toast({
        severity: 'success',
        title: `Invitation envoyée à ${email.trim()}`,
      })
    },
  })
  const ouvrir = (value: boolean) => {
    if (value) {
      setName('')
      setRelation('')
      setEmail('')
      setScopes(['agenda', 'absence'])
      invite.reset()
    }
    setOpen(value)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    invite.mutate()
  }

  return (
    <Popup modal onOpenChange={ouvrir} open={open}>
      <Button
        className="self-start"
        onClick={() => ouvrir(true)}
        variant="gradient"
      >
        <UserPlus aria-hidden className="size-4" />
        Inviter un proche
      </Button>
      <PopupContent aria-describedby={undefined}>
        <form className="contents" onSubmit={submit}>
          <PopupTeteIcone
            description="Il recevra un lien par e-mail pour se connecter."
            icone={UserPlus}
            titre="Inviter un proche"
          />
          <PopupBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="proche-nom">Son nom</Label>
              <Input
                autoComplete="off"
                id="proche-nom"
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                required
                value={name}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="proche-lien">Lien (facultatif)</Label>
              <Input
                id="proche-lien"
                maxLength={40}
                onChange={(e) => setRelation(e.target.value)}
                placeholder="Épouse, fils, voisin…"
                value={relation}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="proche-email">Son adresse e-mail</Label>
              <Input
                autoComplete="off"
                id="proche-email"
                onChange={(e) => setEmail(e.target.value)}
                required
                type="email"
                value={email}
              />
            </div>
            <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
              <legend className="mb-2.5 font-semibold">
                Ce qu’il pourra faire
              </legend>
              <Droits
                onToggle={(scope) => setScopes((s) => basculer(s, scope))}
                scopes={scopes}
              />
            </fieldset>
            <ErrorText error={messageInvitation(invite.error)} />
          </PopupBody>
          <PopupFooter>
            <Button onClick={() => ouvrir(false)} type="button" variant="ghost">
              Annuler
            </Button>
            <Button isLoading={invite.isPending} type="submit">
              Envoyer l’invitation
            </Button>
          </PopupFooter>
        </form>
      </PopupContent>
    </Popup>
  )
}

// Maquettes 37q (téléphone) et 38g (ordinateur).
export const MesProches = () => {
  const proches = useQuery({
    queryKey: PROCHES_KEY,
    queryFn: () => json<Proche[]>('/proches'),
  })
  return (
    <Bloc titre="Mes proches">
      <p className="m-0 text-text-light">
        Un proche peut suivre vos rendez-vous à votre place. Vous choisissez ce
        qu’il voit et vous pouvez retirer l’accès à tout moment.
      </p>
      <ErrorText error={proches.error} />
      {proches.data && proches.data.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {proches.data.map((p) => (
            <UnProche key={p.id} proche={p} />
          ))}
        </ul>
      )}
      <Inviter />
    </Bloc>
  )
}
