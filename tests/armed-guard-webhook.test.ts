import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { createHash, randomUUID } from "node:crypto"
import Stripe from "stripe"
import { NextRequest } from "next/server"
import { adminClient, supabaseReachable, SUPABASE_URL } from "./helpers/supabase"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/stripe", async () => {
  const { default: SDK } = await import("stripe")
  return { STRIPE_ENABLED: true, getStripe: () => new SDK("sk_test_local_only") }
})
vi.mock("@/lib/training/server", () => ({ getTrainingStripe: async () => null, trainingStripeEnabled: () => false }))
import { POST } from "@/app/api/stripe/webhook/route"

const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(SUPABASE_URL)
const reachable = local && await supabaseReachable()
const admin = adminClient()
const stripe = new Stripe("sk_test_local_only")
const secret = "whsec_guard_local_test_only"
let caseId = "", enrollmentId = "", paymentId = "", clientId = ""
const sessionId = "cs_test_webhook_guard"
const fingerprint = createHash("sha256").update(randomUUID()).digest("hex")

describe.skipIf(!reachable)("guard signed webhook with local database", () => {
  beforeAll(async () => {
    process.env.STRIPE_WEBHOOK_SECRET = secret
    const client = await admin.from("clients").select("id, profile_id").eq("email", "client1@carrypath.test").single()
    if (!client.data?.profile_id) throw new Error("Seed client missing")
    clientId = client.data.id
    const kase = await admin.from("cases").insert({ client_id: clientId, stage: "lead", brand: "gln" }).select("id").single()
    if (!kase.data) throw new Error("Test case missing")
    caseId = kase.data.id
    const created = await admin.rpc("create_guard_enrollment", { p_profile_id: client.data.profile_id, p_case_id: caseId,
      p_employer_name: "Example Security", p_residence: "nyc", p_employer_support: "unsure", p_guard_registration: "yes", p_pistol_license: "no" })
    if (created.error || !created.data) throw created.error ?? new Error("Enrollment missing")
    enrollmentId = created.data
    const enrollment = await admin.from("armed_guard_enrollments").select("payment_id").eq("id", enrollmentId).single()
    paymentId = enrollment.data?.payment_id ?? ""
    const reserved = await admin.rpc("reserve_guard_checkout", { p_payment_id: paymentId, p_profile_id: client.data.profile_id,
      p_fingerprint: fingerprint, p_label: "TEST", p_price_cents: 50, p_max_uses: 1 })
    if (reserved.error) throw reserved.error
    await admin.from("payments").update({ stripe_session_id: sessionId }).eq("id", paymentId)
  })
  afterAll(async () => {
    await admin.from("promo_code_claims").delete().eq("code_fingerprint", fingerprint)
    if (enrollmentId) await admin.from("armed_guard_enrollments").delete().eq("id", enrollmentId)
    if (paymentId) await admin.from("payments").delete().eq("id", paymentId)
    if (caseId) await admin.from("cases").delete().eq("id", caseId)
    delete process.env.STRIPE_WEBHOOK_SECRET
  })
  async function send(type: string, paymentStatus: string, amount = 50, signatureValid = true) {
    const body = JSON.stringify({ id: `evt_local_${type}_${paymentStatus}`, object: "event", type,
      data: { object: { id: sessionId, object: "checkout.session", payment_status: paymentStatus, amount_total: amount,
        currency: "usd", payment_intent: "pi_test_guard", metadata: { payment_id: paymentId, case_id: caseId,
          client_id: clientId, package_key: "armed_guard", brand: "gln" } } } })
    const signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret: signatureValid ? secret : "whsec_invalid" })
    return POST(new NextRequest("http://localhost:3000/api/stripe/webhook", { method: "POST", body, headers: { "stripe-signature": signature } }))
  }
  it("rejects an invalid signature and does not fulfill an unpaid checkout", async () => {
    expect((await send("checkout.session.completed", "paid", 50, false)).status).toBe(400)
    expect((await send("checkout.session.completed", "unpaid")).status).toBe(200)
    const payment = await admin.from("payments").select("status").eq("id", paymentId).single()
    expect(payment.data?.status).toBe("pending")
  })
  it("fulfills the verified delayed payment once even if Stripe retries", async () => {
    expect((await send("checkout.session.async_payment_succeeded", "paid")).status).toBe(200)
    expect((await send("checkout.session.async_payment_succeeded", "paid")).status).toBe(200)
    const [payment, enrollment, tasks, kase] = await Promise.all([
      admin.from("payments").select("status").eq("id", paymentId).single(),
      admin.from("armed_guard_enrollments").select("status").eq("id", enrollmentId).single(),
      admin.from("tasks").select("id").eq("case_id", caseId).eq("title", "Review paid armed-guard enrollment"),
      admin.from("cases").select("stage").eq("id", caseId).single(),
    ])
    expect(payment.data?.status).toBe("paid")
    expect(enrollment.data?.status).toBe("paid")
    expect(tasks.data).toHaveLength(1)
    expect(kase.data?.stage).toBe("signed_up_paid")
  })
})
