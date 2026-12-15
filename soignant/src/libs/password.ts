// Miroir de `back/.../schemas/password.schema.ts` : 8 caractères et les quatre types.
export const PASSWORD_RULES =
  'Au moins 8 caractères, avec une majuscule, une minuscule, un chiffre et un caractère spécial.'

export const PASSWORD_CRITERIA = [
  {
    label: '8 caractères minimum',
    error: 'Le mot de passe doit contenir au moins 8 caractères',
    test: (v: string) => v.length >= 8,
  },
  {
    label: 'Une minuscule',
    error: 'Le mot de passe doit contenir une minuscule',
    test: (v: string) => /[a-z]/.test(v),
  },
  {
    label: 'Une majuscule',
    error: 'Le mot de passe doit contenir une majuscule',
    test: (v: string) => /[A-Z]/.test(v),
  },
  {
    label: 'Un chiffre',
    error: 'Le mot de passe doit contenir un chiffre',
    test: (v: string) => /\d/.test(v),
  },
  {
    label: 'Un caractère spécial',
    error: 'Le mot de passe doit contenir un caractère spécial',
    test: (v: string) => /[^A-Za-z0-9]/.test(v),
  },
]

export function passwordError(value: string): string | undefined {
  if (!value) {
    return 'Le mot de passe est nécessaire'
  }
  return PASSWORD_CRITERIA.find((c) => !c.test(value))?.error
}
