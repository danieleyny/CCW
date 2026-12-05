import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/types"
import { ARMED_GUARD_PACKAGE_KEY, ARMED_GUARD_PRICE_CENTS } from "@/lib/armed-guard/checkout"

/** A lead and a paid customer may legitimately share an email. Prefer one
 * unambiguous paid guard enrollment; never pick an arbitrary matching client. */
export async function findSponsorApplicantCase(db: SupabaseClient<Database>, email: string) {
  const normalized = email.trim().toLowerCase()
  const clients = await db.from("clients").select("id, email").ilike("email", normalized)
  if (clients.error) return { error: "Couldn't look up the applicant. Please try again." }
  const matches = (clients.data ?? []).filter((row) => row.email?.toLowerCase() === normalized)
  if (!matches.length) return { error: "No applicant found for that email." }

  const enrollments = await db.from("armed_guard_enrollments").select("client_id, case_id, payment_id, discount_price_cents, discount_code_fingerprint")
    .in("client_id", matches.map((row) => row.id)).eq("status", "paid")
  if (enrollments.error) return { error: "Couldn't verify the applicant's enrollment. Please try again." }
  const paid = enrollments.data ?? []
  if (paid.length > 1) return { error: "More than one paid guard application uses this email. Identify the correct case before linking an employer." }
  if (paid.length === 1) {
    const enrollment = paid[0]
    if (!enrollment.payment_id) return { error: "The guard payment needs review before linking an employer." }
    const payment = await db.from("payments").select("case_id, client_id, status, amount_cents, currency, package_key, brand, stripe_session_id")
      .eq("id", enrollment.payment_id).maybeSingle()
    const row = payment.data
    const validAmount = !!row && ((row.amount_cents >= 50 && row.amount_cents <= ARMED_GUARD_PRICE_CENTS) ||
      (row.amount_cents === 0 && enrollment.discount_price_cents === 0 && !!enrollment.discount_code_fingerprint && !row.stripe_session_id))
    if (payment.error || !row || row.status !== "paid" || row.case_id !== enrollment.case_id || row.client_id !== enrollment.client_id ||
      row.currency.toLowerCase() !== "usd" || row.package_key !== ARMED_GUARD_PACKAGE_KEY || row.brand !== "gln" || !validAmount) {
      return { error: "The guard payment needs review before linking an employer." }
    }
    return { clientId: enrollment.client_id, caseId: enrollment.case_id }
  }
  if (matches.length !== 1) return { error: "More than one applicant record uses this email. Identify the correct case before linking an employer." }

  const kase = await db.from("cases").select("id").eq("client_id", matches[0].id)
    .order("created_at", { ascending: false }).limit(1).maybeSingle()
  if (kase.error) return { error: "Couldn't look up the applicant's case. Please try again." }
  if (!kase.data) return { error: "That applicant has no case yet." }
  return { clientId: matches[0].id, caseId: kase.data.id }
}
