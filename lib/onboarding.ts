import "server-only"
import type { createAdminClient } from "@/lib/supabase/admin"
import type { BrandKey } from "@/config/brands"

type Admin = ReturnType<typeof createAdminClient>

/**
 * Make a freshly-signed-up client immediately ready to work: link their auth
 * profile to a client record (reusing an unclaimed eligibility-quiz lead with
 * the same email if one exists) and open a case. Idempotent — safe to call more
 * than once. Uses the service-role client because it writes across RLS-guarded
 * rows the new user can't yet touch.
 */
export async function ensureClientCaseForProfile(
  admin: Admin,
  opts: { profileId: string; email: string; fullName: string; brand?: BrandKey; referredBySponsorId?: string | null; exactLeadEmail?: boolean; skipLeadClaim?: boolean }
): Promise<{ caseId: string; clientId: string }> {
  const email = opts.email.trim()
  const signupBrand = opts.brand ?? "gln"

  // 1. Already linked to a client? (Ordered limit(1), not maybeSingle: a unique
  // index enforces one row per profile, but ordering keeps this deterministic
  // and non-throwing even against legacy duplicates.)
  const { data: linked } = await admin
    .from("clients")
    .select("id")
    .eq("profile_id", opts.profileId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle()
  let clientId = linked?.id as string | undefined

  // 2. Otherwise adopt an unclaimed lead captured from the quiz/contact form.
  if (!clientId && !opts.skipLeadClaim) {
    let leadQuery = admin
      .from("clients")
      .select("id, signup_brand")
      .is("profile_id", null)
      .order("created_at", { ascending: false })
      .limit(1)
    leadQuery = opts.exactLeadEmail ? leadQuery.eq("email", email) : leadQuery.ilike("email", email)
    const { data: lead } = await leadQuery.maybeSingle()
    if (lead?.id && lead.signup_brand === signupBrand) {
      await admin
        .from("clients")
        .update({ profile_id: opts.profileId, full_name: opts.fullName })
        .eq("id", lead.id)
      clientId = lead.id
    }
  }

  // 3. No prior record — create a fresh client. QA Phase 9: a double-clicked
  // signup fires two concurrent provisioning calls; both can pass steps 1–2 and
  // race the partial unique index on profile_id. Catch the 23505 and adopt the
  // row the winner inserted, so the loser doesn't crash the intake page.
  if (!clientId) {
    const { data: created, error } = await admin
      .from("clients")
      .insert({
        full_name: opts.fullName,
        email,
        track: "resident",
        current_stage: "lead",
        lead_source: "self_signup",
        profile_id: opts.profileId,
        signup_brand: signupBrand,
      })
      .select("id")
      .single()
    if (error) {
      if (error.code === "23505") {
        const { data: raced } = await admin
          .from("clients")
          .select("id")
          .eq("profile_id", opts.profileId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
        clientId = raced?.id
      }
      if (!clientId) throw new Error(error.message ?? "Could not create client")
    } else {
      clientId = created?.id
    }
  }

  // 4. Ensure an active case exists.
  const { data: existing } = await admin
    .from("cases")
    .select("id")
    .eq("client_id", clientId)
    .limit(1)
    .maybeSingle()
  if (existing?.id) return { caseId: existing.id, clientId }

  const { data: kase, error: caseErr } = await admin
    .from("cases")
    // referred_by_sponsor_id is ATTRIBUTION only — it grants the referrer no read access
    // to this case (see the referral channel migration); it only tags who introduced them.
    .insert({ client_id: clientId, stage: "lead", status: "active", brand: signupBrand, referred_by_sponsor_id: opts.referredBySponsorId ?? null })
    .select("id")
    .single()
  if (caseErr || !kase) throw new Error(caseErr?.message ?? "Could not open case")

  // Do not guess a legal category. The applicant chooses an application type
  // next; only then can the requirements engine materialize a truthful baseline.
  return { caseId: kase.id, clientId }
}
