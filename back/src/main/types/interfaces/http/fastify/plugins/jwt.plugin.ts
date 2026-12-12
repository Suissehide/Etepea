export interface JwtPayload {
  userID: string
  // `User.tokenVersion` à l'émission ; absent des jetons antérieurs, lu comme 0.
  tv?: number
}
