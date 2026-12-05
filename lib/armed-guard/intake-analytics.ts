import type { WizardAnswers } from "@/lib/intake/answers"

/** Report a guard case as guard-related even while staff are resolving the
 * category. Never send personal answers or guess a legal track for analytics. */
export function intakeAnalyticsPath(answers: WizardAnswers, directGuard: boolean, licenseTrack: string | null) {
  if (directGuard || licenseTrack === "sponsored_unresolved" || licenseTrack === "carry_guard" || licenseTrack === "special_carry_guard") {
    return licenseTrack === "carry_guard" || licenseTrack === "special_carry_guard" ? licenseTrack : "armed_guard_unresolved"
  }
  if (answers.residence === "non_resident") return answers.nycCarryIntent === "armed_assignment" ? "special_carry_guard" : "special_carry"
  return answers.licenseType === "premises" ? "premises" : "concealed_carry"
}
