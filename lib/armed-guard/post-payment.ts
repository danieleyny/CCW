/** Only call after matching the signed-in user, enrollment, case and payment. */
export function shouldOpenGuardIntake({ checkout, accessVerified, intakeComplete, intakeAvailable }: {
  checkout?: string
  accessVerified: boolean
  intakeComplete: boolean
  intakeAvailable: boolean
}): boolean {
  return checkout === "return" && accessVerified && intakeAvailable && !intakeComplete
}
