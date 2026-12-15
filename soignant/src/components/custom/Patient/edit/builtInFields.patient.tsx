import {
  CURRENT_ACTIVITY_OPTIONS,
  DISTANCE_OPTIONS,
  EDUCATION_LEVEL_OPTIONS,
  GENDER_OPTIONS,
  OCCUPATION_OPTIONS,
} from '../../../../constants/patient.constant.ts'
import { withForm } from '../../../../hooks/formConfig.tsx'
import { BUILT_IN_FIELD_LABELS } from '../../../../utils/builtInFields.ts'
import { patientFormOpts } from './form.patient.ts'

// Un champ natif de `Patient`, partagé entre les services de l'établissement.
export const PatientBuiltInField = withForm({
  ...patientFormOpts,
  props: { fieldKey: '' },
  render: ({ form, fieldKey }) => {
    const label = BUILT_IN_FIELD_LABELS[fieldKey]
    switch (fieldKey) {
      case 'lastName':
        return (
          <form.AppField name="lastName">
            {(field) => <field.Input label={label} />}
          </form.AppField>
        )
      case 'firstName':
        return (
          <form.AppField name="firstName">
            {(field) => <field.Input label={label} />}
          </form.AppField>
        )
      case 'gender':
        return (
          <form.AppField name="gender">
            {(field) => <field.Select options={GENDER_OPTIONS} label={label} />}
          </form.AppField>
        )
      case 'birthDate':
        return (
          <form.AppField name="birthDate">
            {(field) => <field.DatePicker label={label} />}
          </form.AppField>
        )
      case 'phone1':
        return (
          <form.AppField name="phone1">
            {(field) => <field.Input label={label} />}
          </form.AppField>
        )
      case 'phone2':
        return (
          <form.AppField name="phone2">
            {(field) => <field.Input label={label} />}
          </form.AppField>
        )
      case 'email':
        return (
          <form.AppField name="email">
            {(field) => <field.Input label={label} />}
          </form.AppField>
        )
      case 'distance':
        return (
          <form.AppField name="distance">
            {(field) => (
              <field.Select options={DISTANCE_OPTIONS} label={label} />
            )}
          </form.AppField>
        )
      case 'educationLevel':
        return (
          <form.AppField name="educationLevel">
            {(field) => (
              <field.Select options={EDUCATION_LEVEL_OPTIONS} label={label} />
            )}
          </form.AppField>
        )
      case 'occupation':
        return (
          <form.AppField name="occupation">
            {(field) => (
              <field.Select options={OCCUPATION_OPTIONS} label={label} />
            )}
          </form.AppField>
        )
      case 'currentActivity':
        return (
          <form.AppField name="currentActivity">
            {(field) => (
              <field.Select options={CURRENT_ACTIVITY_OPTIONS} label={label} />
            )}
          </form.AppField>
        )
      default:
        return null
    }
  },
})
