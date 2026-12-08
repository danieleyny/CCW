/**
 * Temporary safety hold: the live PLE-01 registry row describes a 38 RCNY
 * pre-license exemption request, while NYC's 2022 adopted-rule summary says
 * that application was repealed. Do not infer what should replace the rule.
 * Keep the underlying case requirement and filing gate intact pending review.
 * https://rules.cityofnewyork.us/rule/conceal-carry-handgun-license-requirements-emergency-rule/
 */
export function isGuardRequirementOnHold(reqCode: string): boolean {
  return reqCode === "PLE-01"
}
