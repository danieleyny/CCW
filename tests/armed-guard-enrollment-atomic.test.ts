import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { adminClient, anonClientFor, supabaseReachable, SUPABASE_URL } from "./helpers/supabase"

const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(SUPABASE_URL)
const reachable = local && await supabaseReachable()
const admin = adminClient()
let profileId = ""
let caseId = ""
let enrollmentId = ""
let paymentId = ""
let otherCaseId = ""
let existingPaymentId = ""
const fields = { p_employer_name: null, p_residence: null, p_employer_support: "unsure", p_guard_registration: "unsure", p_pistol_license: "unsure" }

describe.skipIf(!reachable)("atomic armed-guard enrollment (local only)", () => {
  beforeAll(async () => {
    const c = await admin.from("clients").select("id, profile_id").eq("email", "client1@carrypath.test").single()
    if (!c.data?.profile_id) throw new Error("Seed client missing")
    profileId = c.data.profile_id
    const a = await admin.from("cases").insert({ client_id: c.data.id, stage: "lead", brand: "gln" }).select("id").single()
    const b = await admin.from("cases").insert({ client_id: c.data.id, stage: "lead", brand: "gln" }).select("id").single()
    if (!a.data || !b.data) throw new Error("Test cases missing")
    caseId = a.data.id; otherCaseId = b.data.id
    const payment = await admin.from("payments").insert({ case_id: otherCaseId, client_id: c.data.id, amount_cents: 500, type: "full", status: "pending", brand: "gln" }).select("id").single()
    if (!payment.data) throw new Error("Test payment missing")
    existingPaymentId = payment.data.id
  })
  afterAll(async () => {
    if (enrollmentId) await admin.from("armed_guard_enrollments").delete().eq("id", enrollmentId)
    if (paymentId) await admin.from("payments").delete().eq("id", paymentId)
    if (existingPaymentId) await admin.from("payments").delete().eq("id", existingPaymentId)
    if (caseId) await admin.from("cases").delete().eq("id", caseId)
    if (otherCaseId) await admin.from("cases").delete().eq("id", otherCaseId)
  })
  it("creates one correctly priced pending payment and repeats safely", async () => {
    const args = { p_profile_id: profileId, p_case_id: caseId, ...fields }
    const first = await admin.rpc("create_guard_enrollment", args)
    expect(first.error).toBeNull()
    enrollmentId = first.data!
    const again = await admin.rpc("create_guard_enrollment", args)
    expect(again.data).toBe(enrollmentId)
    const result = await admin.from("armed_guard_enrollments").select("payment_id, status, employer_name, residence").eq("id", enrollmentId).single()
    paymentId = result.data?.payment_id ?? ""
    const payments = await admin.from("payments").select("amount_cents, currency, status, package_key").eq("case_id", caseId)
    expect(payments.data).toEqual([{ amount_cents: 100000, currency: "usd", status: "pending", package_key: "armed_guard" }])
    expect(result.data?.status).toBe("pending")
    expect(result.data?.employer_name).toBeNull()
    expect(result.data?.residence).toBeNull()
  })
  it("does not repurpose an existing payment or allow direct client execution", async () => {
    const args = { p_profile_id: profileId, p_case_id: otherCaseId, ...fields }
    expect((await admin.rpc("create_guard_enrollment", args)).error).toBeTruthy()
    const owner = await anonClientFor("client1@carrypath.test")
    expect((await owner.rpc("create_guard_enrollment", args)).error).toBeTruthy()
    const p = await admin.from("payments").select("amount_cents").eq("id", existingPaymentId).single()
    expect(p.data?.amount_cents).toBe(500)
  })
  it("fulfills only the recorded session and is idempotent across webhook retries", async () => {
    expect(paymentId).toBeTruthy()
    await admin.from("payments").update({ stripe_session_id: "cs_test_guard" }).eq("id", paymentId)
    const wrong = await admin.rpc("fulfill_guard_payment", { p_payment_id: paymentId, p_session_id: "cs_wrong", p_payment_intent: "pi_test" })
    expect(wrong.error).toBeTruthy()
    const before = await admin.from("payments").select("status").eq("id", paymentId).single()
    expect(before.data?.status).toBe("pending")
    const args = { p_payment_id: paymentId, p_session_id: "cs_test_guard", p_payment_intent: "pi_test" }
    const first = await admin.rpc("fulfill_guard_payment", args)
    const retry = await admin.rpc("fulfill_guard_payment", args)
    expect(first.error).toBeNull()
    expect(retry.data).toBe(first.data)
    const payment = await admin.from("payments").select("status").eq("id", paymentId).single()
    const enrollment = await admin.from("armed_guard_enrollments").select("status").eq("id", enrollmentId).single()
    const tasks = await admin.from("tasks").select("id").eq("case_id", caseId).eq("title", "Review paid armed-guard enrollment")
    expect(payment.data?.status).toBe("paid")
    expect(enrollment.data?.status).toBe("paid")
    expect(tasks.data).toHaveLength(1)
    await admin.from("cases").update({ license_track: "carry_guard", application_type: "carry_guard" }).eq("id", caseId)
    const afterClassification = await admin.rpc("fulfill_guard_payment", args)
    expect(afterClassification.error).toBeNull()
    expect(afterClassification.data).toBe(enrollmentId)
  })
})
