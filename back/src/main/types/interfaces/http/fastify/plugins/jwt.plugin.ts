export interface JwtPayload {
  // « Rester connecté » : la session survit à la fermeture du navigateur (30 jours).
  rm?: boolean
  userID: string
  // `User.tokenVersion` à l'émission ; absent des jetons antérieurs, lu comme 0.
  tv?: number
}
