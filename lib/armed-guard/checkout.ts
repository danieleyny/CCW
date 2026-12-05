/** Server-side payment and ownership invariants for an armed-guard enrollment.
 *
 * This module deliberately does not grant access or update any records; callers
 * must use a verified Stripe webhook and perform the database transition
 * atomically. In particular, a return URL, an employer sponsorship, or a partial
 * payment is not evidence that the applicant paid for this service.
 */
export const ARMED_GUARD_PRICE_CENTS = 100_000
export const ARMED_GUARD_PACKAGE_KEY = "armed_guard"

export type GuardPaymentEvidence = {
  paymentId: string
  caseId: string
  clientId: string
  sessionId: string
  expectedSessionId: string
  packageKey: string | null
  brand: string
  amountCents: number
  expectedAmountCents: number
  paymentStatus: string
  currency: string | null
  metadata: Record<string, string | undefined> | null
}

export type GuardPaymentDecision =
  | { accepted: true }
  | { accepted: false; reason: "unpaid" | "amount" | "currency" | "product" | "identity" }

/** Verify against server-derived database values, not browser-provided data. */
export function verifyGuardPayment(e: GuardPaymentEvidence): GuardPaymentDecision {
  if (e.paymentStatus !== "paid") return { accepted: false, reason: "unpaid" }
  if (e.amountCents !== e.expectedAmountCents || e.expectedAmountCents < 50 || e.expectedAmountCents > ARMED_GUARD_PRICE_CENTS) {
    return { accepted: false, reason: "amount" }
  }
  if (e.currency?.toLowerCase() !== "usd") return { accepted: false, reason: "currency" }
  if (e.packageKey !== ARMED_GUARD_PACKAGE_KEY || e.brand !== "gln") {
    return { accepted: false, reason: "product" }
  }
  const m = e.metadata
  if (
    !e.paymentId || !e.caseId || !e.clientId || !e.sessionId || e.sessionId !== e.expectedSessionId ||
    !m || m.payment_id !== e.paymentId || m.case_id !== e.caseId ||
    m.client_id !== e.clientId || m.package_key !== ARMED_GUARD_PACKAGE_KEY ||
    m.brand !== "gln"
  ) return { accepted: false, reason: "identity" }
  return { accepted: true }
}
