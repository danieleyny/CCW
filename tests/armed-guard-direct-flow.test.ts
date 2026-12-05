import { randomUUID } from "node:crypto"
import { afterAll, describe, expect, it, vi } from "vitest"
import { adminClient, anonClient, supabaseReachable, SUPABASE_URL } from "./helpers/supabase"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/admin", async () => {
  const { adminClient } = await import("./helpers/supabase")
  return { createAdminClient: adminClient }
})
import { provisionDirectGuard } from "@/lib/armed-guard/direct-enrollment"
import { processIntake } from "@/lib/intake/process"
import { prepareGuardChecklist } from "@/lib/armed-guard/prepare-checklist"
import { rematerializeCase } from "@/lib/requirements/rematerialize"
import { ensureGuardIntakeReviewTask, GUARD_INTAKE_REVIEW_TASK } from "@/lib/armed-guard/review-task"
import { evaluatePreFilingGate } from "@/lib/qa-gate"
import { findSponsorApplicantCase } from "@/lib/sponsor/applicant-case"

const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(SUPABASE_URL)
const reachable = local && await supabaseReachable()
const admin = adminClient()
let leadId = "", profileId = "", newClientId = "", caseId = "", paymentId = ""
let sponsorId = ""

describe.skipIf(!reachable)("direct guard signup and lead isolation (local only)", () => {
  afterAll(async () => {
    if (paymentId) await admin.from("payments").delete().eq("id", paymentId)
    if (caseId) await admin.from("cases").delete().eq("id", caseId)
    if (sponsorId) await admin.from("sponsors").delete().eq("id", sponsorId)
    if (newClientId) await admin.from("clients").delete().eq("id", newClientId)
    if (leadId) await admin.from("clients").delete().eq("id", leadId)
    if (profileId) await admin.auth.admin.deleteUser(profileId)
  })
  it("starts a session and a separate guard case without adopting a same-email lead", async () => {
    const email = `guard-direct-${randomUUID()}@example.test`
    const lead = await admin.from("clients").insert({ full_name: "Existing lead", email, track: "resident", current_stage: "lead", signup_brand: "gln" }).select("id").single()
    if (lead.error || !lead.data) throw lead.error ?? new Error("No lead")
    leadId = lead.data.id
    const auth = anonClient()
    const signup = await auth.auth.signUp({ email, password: "test-password-123" })
    expect(signup.error).toBeNull()
    expect(signup.data.session).toBeTruthy()
    if (!signup.data.user) throw new Error("No new user")
    profileId = signup.data.user.id
    await provisionDirectGuard(profileId, email)
    const enrollment = await admin.from("armed_guard_enrollments").select("case_id, client_id, payment_id, status").eq("profile_id", profileId).single()
    if (enrollment.error || !enrollment.data) throw enrollment.error ?? new Error("No enrollment")
    caseId = enrollment.data.case_id
    newClientId = enrollment.data.client_id
    paymentId = enrollment.data.payment_id ?? ""
    expect(newClientId).not.toBe(leadId)
    expect(enrollment.data.status).toBe("pending")
    const leadAfter = await admin.from("clients").select("profile_id, full_name").eq("id", leadId).single()
    expect(leadAfter.data).toEqual({ profile_id: null, full_name: "Existing lead" })
    const payment = await admin.from("payments").select("amount_cents, status, package_key").eq("id", paymentId).single()
    expect(payment.data).toMatchObject({ amount_cents: 100000, status: "pending", package_key: "armed_guard" })
    await provisionDirectGuard(profileId, email)
    const again = await admin.from("armed_guard_enrollments").select("id").eq("profile_id", profileId)
    expect(again.data).toHaveLength(1)
  })
  it("connects the paid account to intake, holds the category, then prepares guard requirements after the employer is linked", async () => {
    const sessionId = `cs_test_${randomUUID()}`
    expect((await admin.from("payments").update({ stripe_session_id: sessionId }).eq("id", paymentId)).error).toBeNull()
    const fulfillment = await admin.rpc("fulfill_guard_payment", { p_payment_id: paymentId, p_session_id: sessionId, p_payment_intent: "pi_test_guard_journey" })
    expect(fulfillment.error).toBeNull()
    const email = (await admin.from("clients").select("email").eq("id", newClientId).single()).data?.email
    expect(email).toBeTruthy()
    expect(await findSponsorApplicantCase(admin, email!)).toEqual({ clientId: newClientId, caseId })
    const changed = await admin.from("payments").update({ status: "pending" }).eq("id", paymentId)
    expect(changed.error).toBeNull()
    try {
      expect((await findSponsorApplicantCase(admin, email!)).error).toMatch(/payment needs review/i)
    } finally {
      await admin.from("payments").update({ status: "paid" }).eq("id", paymentId)
    }
    const answers = { residence: "nyc" as const, legalState: "NY", otherPistolLicense: false, guardEmployerName: "Example Security" }
    await processIntake(admin, caseId, "nyc", answers)
    const held = await admin.from("cases").select("license_track, application_type").eq("id", caseId).single()
    expect(held.data).toEqual({ license_track: "sponsored_unresolved", application_type: null })
    await rematerializeCase(admin, caseId)
    const before = await admin.from("case_requirements").select("req_code").eq("case_id", caseId)
    expect(before.data).toHaveLength(0)
    const saved = await admin.from("intake_sessions").upsert({ case_id: caseId, current_step: 6, completed_at: new Date().toISOString(), answers }, { onConflict: "case_id" })
    expect(saved.error).toBeNull()
    await ensureGuardIntakeReviewTask(admin, caseId)
    await ensureGuardIntakeReviewTask(admin, caseId)
    const tasks = await admin.from("tasks").select("id").eq("case_id", caseId).eq("title", GUARD_INTAKE_REVIEW_TASK)
    expect(tasks.data).toHaveLength(1)
    const sponsor = await admin.from("sponsors").insert({ legal_name: `Test ${randomUUID()}` }).select("id").single()
    expect(sponsor.data).toBeTruthy()
    sponsorId = sponsor.data!.id
    const linked = await admin.from("case_sponsorships").insert({ case_id: caseId, sponsor_id: sponsorId, invited_email: "guard-rep@example.test" })
    expect(linked.error).toBeNull()
    const result = await prepareGuardChecklist(admin, caseId)
    expect(result).toEqual({ ok: true, track: "carry_guard" })
    const after = await admin.from("cases").select("license_track, application_type").eq("id", caseId).single()
    expect(after.data).toEqual({ license_track: "carry_guard", application_type: "carry_guard" })
    const rows = await admin.from("case_requirements").select("req_code,status").eq("case_id", caseId)
    expect(rows.data?.some((r) => r.req_code === "GRD-01" && r.status === "pending")).toBe(true)
    expect(rows.data?.some((r) => r.req_code === "SPN-01" && r.status === "pending")).toBe(true)
    const gate = await evaluatePreFilingGate(admin, caseId)
    expect(gate.blockers.some((blocker) => blocker.kind === "legal_review")).toBe(true)
  })
})
