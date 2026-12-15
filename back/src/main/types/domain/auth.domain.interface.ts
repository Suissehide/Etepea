import type { MeResponse } from '../../utils/me-mapper'

export type SignInResponse = {
  accessToken: string
  refreshToken: string
  // « Rester connecté » : cookies persistants (30 jours) plutôt que de session.
  remember: boolean
  me: MeResponse
}
export type SignOutResponse = {
  success: boolean
}

export interface AuthDomainInterface {
  signIn: (
    email: string,
    password: string,
    remember?: boolean,
  ) => Promise<SignInResponse>
  refresh: (refreshToken: string) => Promise<SignInResponse>
  signOut: (refreshToken: string | undefined) => Promise<SignOutResponse>
}
