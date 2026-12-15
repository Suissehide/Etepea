import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { useAppForm } from '../../../hooks/formConfig.tsx'
import { PathwayEnrollmentSettings } from './pathwayEnrollmentSettings.tsx'

let values: {
  transmissionNotesRequired: boolean
  firstAppointmentOnly: boolean
  optional: boolean
}

function Harness() {
  const form = useAppForm({
    defaultValues: {
      name: '',
      color: '',
      mainTag: '',
      transmissionNotesRequired: false,
      firstAppointmentOnly: false,
      optional: false,
    },
  })
  return (
    <form.Subscribe selector={(s) => s.values}>
      {(v) => {
        values = v
        return <PathwayEnrollmentSettings form={form} />
      }}
    </form.Subscribe>
  )
}

describe('PathwayEnrollmentSettings', () => {
  it('écrit firstAppointmentOnly, transmissionNotesRequired et optional', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    expect(
      screen.getByRole('radio', { name: /Tous les rendez-vous/ }),
    ).toBeChecked()
    expect(
      screen.getByRole('switch', {
        name: /Notes de transmission obligatoires/,
      }),
    ).not.toBeChecked()

    await user.click(screen.getByRole('radio', { name: /premier créneau/ }))
    expect(values.firstAppointmentOnly).toBe(true)

    await user.click(
      screen.getByRole('switch', {
        name: /Notes de transmission obligatoires/,
      }),
    )
    expect(values.transmissionNotesRequired).toBe(true)

    await user.click(screen.getByRole('switch', { name: /Parcours optionnel/ }))
    expect(values.optional).toBe(true)
  })
})
