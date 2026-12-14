import { createFileRoute, redirect } from '@tanstack/react-router'
import { useState } from 'react'

import type { PortalSettings } from '@/api/patientPortal.api.ts'
import DashboardLayout from '@/components/dashboard.layout.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { can } from '@/hooks/useCan.ts'
import {
  usePatientPortalSettingsQuery,
  useUpdatePatientPortalSettingsMutation,
} from '@/queries/usePatientPortal.ts'
import { resolveTenantContext } from '@/utils/tenantContext.ts'

// Maquette 37t : ce que les patients du service voient dans leur espace.
export const Route = createFileRoute(
  '/_authenticated/e/$establishmentId/s/$serviceId/_settings/espace-patient',
)({
  beforeLoad: ({ context, params }) => {
    const tenant = resolveTenantContext(context.authState.user, params)
    if (!can(tenant, 'patient-portal:manage')) {
      throw redirect({
        to: '/e/$establishmentId/s/$serviceId/agenda',
        params,
      })
    }
  },
  component: EspacePatientPage,
})

function EspacePatientPage() {
  const { data } = usePatientPortalSettingsQuery()
  return (
    <DashboardLayout>{data && <Formulaire initial={data} />}</DashboardLayout>
  )
}

function Formulaire({ initial }: { initial: PortalSettings }) {
  const enregistrer = useUpdatePatientPortalSettingsMutation()
  const [phone, setPhone] = useState(initial.phone ?? '')
  const [hours, setHours] = useState(initial.hours ?? '')
  const [delai, setDelai] = useState(String(initial.absenceDelayHours))
  const delaiValide = /^\d+$/.test(delai) && Number(delai) <= 168

  return (
    <div className="flex max-w-[640px] flex-col gap-5">
      <div>
        <h1 className="font-bold text-2xl text-foreground">Espace patient</h1>
        <p className="text-sm text-text-light">
          Ce que les patients du service {initial.name} voient dans leur espace
          : qui appeler et jusqu'à quand ils peuvent signaler une absence en
          ligne.
        </p>
      </div>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          enregistrer.mutate({
            phone: phone.trim() || null,
            hours: hours.trim() || null,
            absenceDelayHours: Number(delai),
          })
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="portail-telephone">Téléphone du service</Label>
          <Input
            id="portail-telephone"
            maxLength={40}
            onChange={(e) => setPhone(e.target.value)}
            type="tel"
            value={phone}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="portail-horaires">Horaires pour appeler</Label>
          <Input
            id="portail-horaires"
            maxLength={80}
            onChange={(e) => setHours(e.target.value)}
            placeholder="Du lundi au vendredi, de 9 h à 17 h"
            value={hours}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="portail-delai">
            Délai pour signaler une absence (heures avant la séance)
          </Label>
          <Input
            aria-invalid={!delaiValide}
            className="w-32"
            id="portail-delai"
            inputMode="numeric"
            onChange={(e) => setDelai(e.target.value)}
            value={delai}
          />
          <p className="text-xs text-text-light">
            Passé ce délai, le patient est invité à appeler le service. Entre 0
            et 168 heures.
          </p>
        </div>
        <Button
          className="self-start"
          disabled={!delaiValide}
          isLoading={enregistrer.isPending}
          type="submit"
        >
          Enregistrer
        </Button>
      </form>
    </div>
  )
}
