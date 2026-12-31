import "server-only"

// Dec 31, 2026 in America/New_York (EST). The end is exclusive.
export const yearEnd = Date.parse("2027-01-01T05:00:00Z")
export const campaignLabel = "GLN-YEAR-END-2026"
export function offerOpen(brand?: string, now = Date.now()) {
  return brand === "gln" && now >= yearEnd - 86400000 && now < yearEnd
}

export function mailingDue(now = Date.now()) {
  const at = Date.parse("2026-12-31T15:00:00Z")
  return now >= at && now < at + 10 * 60000
}

// Stripe requires at least 30 minutes. Explicitly close late sessions at midnight.
export function checkoutExpiry(now: number) {
  return Math.max(yearEnd / 1000, Math.ceil(now / 1000) + 31 * 60)
}
