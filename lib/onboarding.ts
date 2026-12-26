import "server-only"
import { readFound, recordFound } from "@/lib/lead-source-server"
import type { createAdminClient } from "@/lib/supabase/admin"
import type { BrandKey } from "@/config/brands"

type Admin = ReturnType<typeof createAdminClient>

/**
 * Make a freshly-signed-up client immediately ready to work: link their auth
 * profile to a new client record and open a case. An email match alone does not
 * establish ownership of an existing lead. Idempotent — safe to call more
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

  // Never attach an existing lead merely because the supplied email matches.
  // Signup may grant a session without email verification. Staff can reconcile
  // records after independently confirming the person's identity and consent.
  let matchingLeadId: string | null = null
  if (!clientId && !opts.skipLeadClaim) {
    const { data: lead } = await admin.from("clients")
      .select("id")
      .is("profile_id", null)
      .eq("email", email)
      .eq("signup_brand", signupBrand)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
    matchingLeadId = lead?.id ?? null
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

  await recordFound(admin, await readFound(), { clientId: clientId!, caseId: kase.id, via: "self_signup" })

  if (matchingLeadId) {
    const task = await admin.from("tasks").insert({
      case_id: kase.id,
      title: "Review possible existing lead",
      description: `A separate unclaimed lead (${matchingLeadId}) has the same email. Verify identity and consent independently before reconciling records. No access has been granted to the older record.`,
      status: "open",
      priority: 1,
    })
    if (task.error) console.error("[onboarding] possible lead review task failed", task.error.code)
  }

  // Do not guess a legal category. The applicant chooses an application type
  // next; only then can the requirements engine materialize a truthful baseline.
  return { caseId: kase.id, clientId }
}
