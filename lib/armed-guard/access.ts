import "server-only"
import { createClient } from "@/lib/supabase/server"
import { ARMED_GUARD_PRICE_CENTS, ARMED_GUARD_PACKAGE_KEY } from "@/lib/armed-guard/checkout"

/** RLS-scoped: non-guard cases pass; a self-paid guard case requires real payment. */
export async function guardCaseAccess(caseId: string): Promise<{ allowed: boolean; guard: boolean }> {
  const db = await createClient()
  const result = await db.from("armed_guard_enrollments").select("status, payment_id, case_id, client_id, discount_code_fingerprint, discount_price_cents")
    .eq("case_id", caseId).maybeSingle()
  if (result.error) return { allowed: false, guard: true }
  const enrollment = result.data
  if (!enrollment) return { allowed: true, guard: false }
  if (enrollment.status !== "paid" || !enrollment.payment_id) return { allowed: false, guard: true }
  const payment = await db.from("payments").select("status, amount_cents, currency, package_key, brand, case_id, client_id, stripe_session_id")
    .eq("id", enrollment.payment_id).maybeSingle()
  const p = payment.data
  return { guard: true, allowed: !payment.error && !!p && p.status === "paid" &&
    ((p.amount_cents >= 50 && p.amount_cents <= ARMED_GUARD_PRICE_CENTS) ||
      (p.amount_cents === 0 && enrollment.discount_price_cents === 0 && !!enrollment.discount_code_fingerprint && !p.stripe_session_id)) && p.currency.toLowerCase() === "usd" &&
    p.package_key === ARMED_GUARD_PACKAGE_KEY && p.brand === "gln" &&
    p.case_id === enrollment.case_id && p.client_id === enrollment.client_id }
}
