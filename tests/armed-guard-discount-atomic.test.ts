import { createHash, randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { adminClient, anonClientFor, supabaseReachable, SUPABASE_URL } from "./helpers/supabase"

const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(SUPABASE_URL)
const reachable = local && await supabaseReachable()
const admin = adminClient()
const fingerprint = createHash("sha256").update(randomUUID()).digest("hex")
let profileId = ""
const cases: string[] = []
const payments: string[] = []

describe.skipIf(!reachable)("guard discount reservation (local only)", () => {
  beforeAll(async () => {
    const client = await admin.from("clients").select("id, profile_id").eq("email", "client1@carrypath.test").single()
    if (!client.data?.profile_id) throw new Error("seed client missing")
    profileId = client.data.profile_id
    for (let i = 0; i < 2; i++) {
      const kase = await admin.from("cases").insert({ client_id: client.data.id, stage: "lead", brand: "gln" }).select("id").single()
      if (!kase.data) throw new Error("case setup failed")
      cases.push(kase.data.id)
      const enrollment = await admin.rpc("create_guard_enrollment", { p_profile_id: profileId, p_case_id: kase.data.id,
        p_employer_name: null, p_residence: null, p_employer_support: "unsure", p_guard_registration: "unsure", p_pistol_license: "unsure" })
      if (enrollment.error) throw enrollment.error
      const row = await admin.from("armed_guard_enrollments").select("payment_id").eq("id", enrollment.data).single()
      if (!row.data?.payment_id) throw new Error("payment setup failed")
      payments.push(row.data.payment_id)
    }
  })
  afterAll(async () => {
    await admin.from("promo_code_claims").delete().eq("code_fingerprint", fingerprint)
    for (const id of cases) await admin.from("armed_guard_enrollments").delete().eq("case_id", id)
    for (const id of payments) await admin.from("payments").delete().eq("id", id)
    for (const id of cases) await admin.from("cases").delete().eq("id", id)
  })
  const args = (paymentId: string) => ({ p_payment_id: paymentId, p_profile_id: profileId, p_fingerprint: fingerprint,
    p_label: "TEST", p_price_cents: 50, p_max_uses: 1 })

  it("reserves once, allows a retry, and refuses another case or owner", async () => {
    const results = await Promise.all(payments.map((id) => admin.rpc("reserve_guard_checkout", args(id))))
    const winner = results.findIndex((result) => result.data === 50 && !result.error)
    expect(winner).toBeGreaterThanOrEqual(0)
    expect(results.filter((result) => result.data === 50 && !result.error)).toHaveLength(1)
    if (winner === 1) {
      payments.reverse()
      cases.reverse()
    }
    expect((await admin.rpc("reserve_guard_checkout", args(payments[0]))).data).toBe(50)
    expect((await admin.rpc("reserve_guard_checkout", args(payments[1]))).error).toBeTruthy()
    const other = await admin.rpc("reserve_guard_checkout", { ...args(payments[1]), p_profile_id: randomUUID() })
    expect(other.error).toBeTruthy()
    const owner = await anonClientFor("client1@carrypath.test")
    expect((await owner.rpc("reserve_guard_checkout", args(payments[0]))).error).toBeTruthy()
    const full = await admin.rpc("reserve_guard_checkout", { ...args(payments[1]), p_fingerprint: null,
      p_label: null, p_price_cents: null, p_max_uses: null })
    expect(full.data).toBe(100000)
    expect((await admin.rpc("reserve_guard_checkout", args(payments[1]))).error).toBeTruthy()
  })

  it("fulfills only a confirmed matching session backed by the claimed discount", async () => {
    await admin.from("payments").update({ stripe_session_id: "cs_test_discount" }).eq("id", payments[0])
    expect((await admin.rpc("fulfill_guard_payment", { p_payment_id: payments[0], p_session_id: "wrong", p_payment_intent: "pi_test" })).error).toBeTruthy()
    const claim = await admin.from("promo_code_claims").select("client_id").eq("code_fingerprint", fingerprint).single()
    expect(claim.data?.client_id).toBeTruthy()
    await admin.from("promo_code_claims").delete().eq("code_fingerprint", fingerprint)
    expect((await admin.rpc("fulfill_guard_payment", { p_payment_id: payments[0], p_session_id: "cs_test_discount", p_payment_intent: "pi_test" })).error).toBeTruthy()
    const restored = await admin.from("promo_code_claims").insert({ code_fingerprint: fingerprint, code_label: "TEST", case_id: cases[0], client_id: claim.data!.client_id })
    expect(restored.error).toBeNull()
    const fulfilled = await admin.rpc("fulfill_guard_payment", { p_payment_id: payments[0], p_session_id: "cs_test_discount", p_payment_intent: "pi_test" })
    expect(fulfilled.error).toBeNull()
    const payment = await admin.from("payments").select("amount_cents, status").eq("id", payments[0]).single()
    expect(payment.data).toEqual({ amount_cents: 50, status: "paid" })
  })

  it("resets only the expected unpaid full-price session, once, for its owner", async () => {
    const id = payments[1]
    expect((await admin.from("payments").update({ stripe_session_id: "cs_test_restart" }).eq("id", id)).error).toBeNull()
    const input = { p_payment_id: id, p_profile_id: profileId, p_expected_session_id: "cs_test_restart" }
    expect((await admin.rpc("reset_undiscounted_guard_checkout", { ...input, p_profile_id: randomUUID() })).data).toBe(false)
    expect((await admin.rpc("reset_undiscounted_guard_checkout", { ...input, p_expected_session_id: "wrong" })).data).toBe(false)
    const owner = await anonClientFor("client1@carrypath.test")
    expect((await owner.rpc("reset_undiscounted_guard_checkout", input)).error).toBeTruthy()
    const before = await admin.from("payments").select("updated_at").eq("id", id).single()
    const results = await Promise.all([admin.rpc("reset_undiscounted_guard_checkout", input), admin.rpc("reset_undiscounted_guard_checkout", input)])
    expect(results.filter((result) => result.data === true)).toHaveLength(1)
    const after = await admin.from("payments").select("status, amount_cents, stripe_session_id, updated_at").eq("id", id).single()
    expect(after.data).toMatchObject({ status: "pending", amount_cents: 100000, stripe_session_id: null })
    expect(after.data?.updated_at).not.toEqual(before.data?.updated_at)
    const enrollment = await admin.from("armed_guard_enrollments").select("status").eq("payment_id", id).single()
    expect(enrollment.data?.status).toBe("pending")
  })
})
