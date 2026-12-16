import { Button } from '@etepea/ui/button'
import { Etiquette } from '@etepea/ui/etiquette'
import { PopupTeteIcone } from '@etepea/ui/pastilleIcone'
import { Popup, PopupBody, PopupContent, PopupFooter } from '@etepea/ui/popup'
import { useToast } from '@etepea/ui/useToast'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Clock,
  FileText,
  Info,
  LogOut,
  Phone,
  TriangleAlert,
} from 'lucide-react'
import { useState } from 'react'

import { json, ME_KEY, type Me, post, type ServiceInfo } from '../api'
import { realDate } from '../dates'
import { navigate } from '../router'
import { Bloc, Ecran, initiales } from '../ui'
import { MesProches } from './Proches'
import { Rappels } from './Rappels'
import { TermsText } from './Terms'

const MesInformations = ({ me }: { me: Me }) => (
  <Bloc titre="Mes informations">
    <div className="flex items-center gap-3.5">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/10 font-bold text-lg text-primary confort:size-14 confort:text-xl">
        {initiales(me)}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-bold text-lg confort:text-xl">
          {me.proche?.name ?? `${me.firstName} ${me.lastName}`}
        </span>
        <span className="text-text-light">
          {me.proche
            ? `Proche de ${me.firstName} ${me.lastName}`
            : `Patient · ${me.establishmentName}`}
        </span>
      </span>
    </div>
    <dl className="m-0 flex flex-col gap-0.5 border-border border-t pt-3 md:flex-row md:gap-3">
      <dt className="text-text-light md:w-44 md:shrink-0">
        E-mail de connexion
      </dt>
      <dd className="m-0 break-all font-semibold">{me.email}</dd>
    </dl>
    <p className="m-0 flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-text-light">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
      Une erreur ? Le secrétariat de votre service la corrige.
    </p>
  </Bloc>
)

// Un service par patient le plus souvent ; suivi dans plusieurs, un seul encart les liste tous.
const UnService = ({
  service,
  premier,
}: {
  service: ServiceInfo
  premier: boolean
}) => (
  <div
    className={`flex flex-col gap-3 ${premier ? '' : 'border-border border-t pt-3'}`}
  >
    <p className="m-0 font-semibold">{service.name}</p>
    {service.phone && (
      <p className="m-0 flex items-center gap-2.5">
        <Phone aria-hidden className="size-4 shrink-0 text-text-light" />
        <strong>{service.phone}</strong>
      </p>
    )}
    {service.hours && (
      <p className="m-0 flex items-center gap-2.5">
        <Clock aria-hidden className="size-4 shrink-0 text-text-light" />
        {service.hours}
      </p>
    )}
    {service.phone && (
      <Button asChild className="self-start" variant="gradient">
        <a
          aria-label={`Appeler ${service.name}`}
          href={`tel:${service.phone.replace(/\s/g, '')}`}
        >
          <Phone aria-hidden className="size-4" />
          Appeler le service
        </a>
      </Button>
    )}
  </div>
)

const MesServices = ({ services }: { services: ServiceInfo[] }) =>
  services.length === 0 ? null : (
    <Bloc titre={services.length > 1 ? 'Mes services' : 'Mon service'}>
      {services.map((s, rang) => (
        <UnService key={s.id} premier={rang === 0} service={s} />
      ))}
    </Bloc>
  )

const Conditions = ({ me }: { me: Me }) => {
  const [open, setOpen] = useState(false)
  return (
    <Bloc titre="Conditions d’utilisation">
      {me.termsAcceptedAt && (
        <p className="m-0 flex flex-wrap items-center gap-2 text-text-light">
          <Etiquette ton="succes">Acceptées</Etiquette>
          le {realDate(me.termsAcceptedAt)}
          {me.termsVersion && ` · version ${me.termsVersion}`}
        </p>
      )}
      <Popup modal onOpenChange={setOpen} open={open}>
        <Button
          className="self-start"
          onClick={() => setOpen(true)}
          variant="gradient"
        >
          <FileText aria-hidden className="size-4" />
          Relire les conditions
        </Button>
        <PopupContent aria-describedby={undefined}>
          <PopupTeteIcone
            description={
              me.termsAcceptedAt
                ? `Acceptées le ${realDate(me.termsAcceptedAt)}`
                : undefined
            }
            icone={FileText}
            titre="Conditions d’utilisation"
          />
          <PopupBody>
            <TermsText />
          </PopupBody>
          <PopupFooter>
            <Button onClick={() => setOpen(false)} variant="ghost">
              Fermer
            </Button>
          </PopupFooter>
        </PopupContent>
      </Popup>
    </Bloc>
  )
}

const Renoncer = ({
  onConfirm,
  pending,
  texte,
  libelle,
}: {
  onConfirm: () => void
  pending: boolean
  texte: string
  libelle: string
}) => {
  const [open, setOpen] = useState(false)
  return (
    <Popup modal onOpenChange={setOpen} open={open}>
      <Button
        className="self-start"
        onClick={() => setOpen(true)}
        variant="destructive-outline"
      >
        {libelle}
      </Button>
      <PopupContent aria-describedby={undefined}>
        <PopupTeteIcone
          icone={TriangleAlert}
          titre={`${libelle} ?`}
          ton="danger"
        />
        <PopupBody>
          <p className="m-0">{texte}</p>
        </PopupBody>
        <PopupFooter>
          <Button onClick={() => setOpen(false)} variant="ghost">
            Annuler
          </Button>
          <Button isLoading={pending} onClick={onConfirm} variant="destructive">
            {libelle}
          </Button>
        </PopupFooter>
      </PopupContent>
    </Popup>
  )
}

export const Profile = ({ me }: { me: Me }) => {
  const queryClient = useQueryClient()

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

  const renoncement = me.proche
    ? `Vous ne pourrez plus vous y connecter. ${me.firstName} pourra vous inviter à nouveau.`
    : 'Vous ne pourrez plus vous y connecter. Votre suivi continue normalement, et votre équipe pourra vous inviter à nouveau si vous le demandez.'

  return (
    <Ecran titre="Mon profil">
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <div className="flex flex-col gap-4">
          <MesInformations me={me} />
          <MesServices services={me.services} />
          {!me.proche && <MesProches />}
        </div>
        <div className="flex flex-col gap-4">
          <Conditions me={me} />
          {!me.proche && <Rappels />}
          <Bloc titre="Session">
            <p className="m-0 text-text-light">
              Sur un ordinateur partagé, pensez à vous déconnecter.
            </p>
            <Button
              className="self-start"
              isLoading={signOut.isPending}
              onClick={() => signOut.mutate()}
              variant="gradient"
            >
              <LogOut aria-hidden className="size-4" />
              Me déconnecter
            </Button>
          </Bloc>
          <Bloc
            danger
            titre={
              me.proche
                ? 'Ne plus suivre cet espace'
                : 'Fermer mon espace patient'
            }
          >
            <p className="m-0 text-text-light">{renoncement}</p>
            <Renoncer
              libelle={me.proche ? 'Ne plus suivre' : 'Fermer mon espace'}
              texte={renoncement}
              onConfirm={() => renounce.mutate()}
              pending={renounce.isPending}
            />
          </Bloc>
        </div>
      </div>
    </Ecran>
  )
}
