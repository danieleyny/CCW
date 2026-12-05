import { randomUUID } from "node:crypto"
import { afterAll, describe, expect, it, vi } from "vitest"
import { adminClient, anonClient, supabaseReachable, SUPABASE_URL } from "./helpers/supabase"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/admin", async () => {
  const { adminClient } = await import("./helpers/supabase")
  return { createAdminClient: adminClient }
})
import { provisionDirectGuard } from "@/lib/armed-guard/direct-enrollment"

const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(SUPABASE_URL)
const reachable = local && await supabaseReachable()
const admin = adminClient()
let leadId = "", profileId = "", newClientId = "", caseId = "", paymentId = ""

describe.skipIf(!reachable)("direct guard signup and lead isolation (local only)", () => {
  afterAll(async () => {
    if (paymentId) await admin.from("payments").delete().eq("id", paymentId)
    if (caseId) await admin.from("cases").delete().eq("id", caseId)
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
})
