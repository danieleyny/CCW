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

describe.skipIf(!reachable)("full guard discount redemption", () => {
  beforeAll(async () => {
    const client = await admin.from("clients").select("id, profile_id").eq("email", "client1@carrypath.test").single()
    if (!client.data?.profile_id) throw new Error("seed client missing")
    profileId = client.data.profile_id
    for (let i = 0; i < 3; i++) {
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
  const args = (paymentId: string) => ({ p_payment_id: paymentId, p_profile_id: profileId, p_fingerprint: fingerprint, p_label: "TEST" })

  it("is service-only, checks ownership, and won't replace a Stripe reservation", async () => {
    const owner = await anonClientFor("client1@carrypath.test")
    expect((await owner.rpc("redeem_guard_full_discount", args(payments[0]))).error).toBeTruthy()
    expect((await admin.rpc("redeem_guard_full_discount", { ...args(payments[0]), p_profile_id: randomUUID() })).error).toBeTruthy()
    const reserved = await admin.rpc("reserve_guard_checkout", { p_payment_id: payments[2], p_profile_id: profileId,
      p_fingerprint: null, p_label: null, p_price_cents: null, p_max_uses: null })
    expect(reserved.error).toBeNull()
    expect((await admin.rpc("redeem_guard_full_discount", args(payments[2]))).error).toBeTruthy()
  })
  it("grants the waiver once under concurrent requests and is idempotent only for the winner", async () => {
    const results = await Promise.all(payments.slice(0, 2).map(id => admin.rpc("redeem_guard_full_discount", args(id))))
    const winner = results.findIndex(x => !!x.data && !x.error)
    expect(winner).toBeGreaterThanOrEqual(0)
    expect(results.filter(x => !!x.data && !x.error)).toHaveLength(1)
    const retry = await admin.rpc("redeem_guard_full_discount", args(payments[winner]))
    expect(retry.error).toBeNull()
    const payment = await admin.from("payments").select("amount_cents, status, stripe_session_id, description").eq("id", payments[winner]).single()
    expect(payment.data).toMatchObject({ amount_cents: 0, status: "paid", stripe_session_id: null, description: "Armed guard service fee waived — no payment collected" })
    const enrollment = await admin.from("armed_guard_enrollments").select("status, discount_price_cents").eq("case_id", cases[winner]).single()
    expect(enrollment.data).toEqual({ status: "paid", discount_price_cents: 0 })
    const logs = await admin.from("activity_log").select("id").eq("case_id", cases[winner]).eq("action", "armed_guard.fee_waived")
    expect(logs.data).toHaveLength(1)
  })
})
