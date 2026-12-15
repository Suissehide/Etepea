import { Label } from '@etepea/ui/label'
import { MultiSelect } from '@etepea/ui/select'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useMemo } from 'react'

import { SoignantApi } from '../../api/soignant.api.ts'
import { apiUrl } from '../../constants/config.constant.ts'
import { SOIGNANT } from '../../constants/process.constant.ts'

// Les soignants d'un service DONNÉ, pour les écrans sans service courant (établissement, profil).
export function SoignantDuServiceSelect({
  establishmentId,
  serviceId,
  value,
  onChange,
  label = 'Soignants',
  labelClassName,
  placeholder = 'Aucun soignant',
  disabled,
}: {
  establishmentId: string
  serviceId: string
  value: string[]
  onChange: (soignantIds: string[]) => void
  label?: ReactNode
  labelClassName?: string
  placeholder?: string
  disabled?: boolean
}) {
  const { data: soignants } = useQuery({
    queryKey: [SOIGNANT.GET_ALL_OF_SERVICE, establishmentId, serviceId],
    queryFn: () =>
      SoignantApi.getAll(`${apiUrl}/e/${establishmentId}/s/${serviceId}`),
  })
  const options = useMemo(
    () =>
      (soignants ?? [])
        .filter((s) => !s.inactive || value.includes(s.id))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
        .map((s) => ({ value: s.id, label: s.name })),
    [soignants, value],
  )
  const id = `soignant-${serviceId}`
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className={labelClassName}>
        {label}
      </Label>
      <MultiSelect
        id={id}
        options={options}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  )
}
