/**
 * NYPD's safeguard acknowledgement requires the designated person to be a
 * New York State resident. Keep this check shared so intake, details, document
 * generation, and outreach cannot drift into different interpretations.
 */
export const SAFEGUARD_NY_RESIDENCY_ERROR =
  "Your safeguard person must be a New York State resident. Choose someone who lives in New York before continuing."

export function isNewYorkState(value: unknown): boolean {
  if (typeof value !== "string") return false
  const normalized = value.trim().toUpperCase().replace(/[.\s]/g, "")
  return normalized === "NY" || normalized === "NEWYORK"
}

/** Return a user-facing blocker when the safeguard state is missing or outside NY. */
export function safeguardResidencyIssue(value: unknown): string | null {
  return isNewYorkState(value) ? null : SAFEGUARD_NY_RESIDENCY_ERROR
}
