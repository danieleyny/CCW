import { describe, expect, it } from "vitest"
import { verifyGuardPayment, type GuardPaymentEvidence } from "@/lib/armed-guard/checkout"

const valid: GuardPaymentEvidence = {
  paymentId: "pay-1", caseId: "case-1", clientId: "client-1", sessionId: "cs_1", expectedSessionId: "cs_1",
  packageKey: "armed_guard", brand: "gln", amountCents: 100_000, expectedAmountCents: 100_000,
  paymentStatus: "paid", currency: "usd",
  metadata: { payment_id: "pay-1", case_id: "case-1", client_id: "client-1", package_key: "armed_guard", brand: "gln" },
}

describe("armed-guard payment evidence", () => {
  it("accepts the correct confirmed full payment", () => {
    expect(verifyGuardPayment(valid)).toEqual({ accepted: true })
  })

  it("checks a discounted Stripe total against the server-reserved amount", () => {
    expect(verifyGuardPayment({ ...valid, amountCents: 50, expectedAmountCents: 50 })).toEqual({ accepted: true })
  })

  it.each([
    [{ paymentStatus: "unpaid" }, "unpaid"],
    [{ paymentStatus: "no_payment_required" }, "unpaid"],
    [{ amountCents: 50_000 }, "amount"],
    [{ expectedAmountCents: 50_000 }, "amount"],
    [{ currency: "eur" }, "currency"],
    [{ currency: null }, "currency"],
    [{ brand: "fl" }, "product"],
    [{ packageKey: "full_concierge" }, "product"],
    [{ sessionId: "" }, "identity"],
    [{ sessionId: "cs_different" }, "identity"],
    [{ metadata: null }, "identity"],
    [{ metadata: { ...valid.metadata, case_id: "another-case" } }, "identity"],
    [{ metadata: { ...valid.metadata, client_id: "another-client" } }, "identity"],
    [{ metadata: { ...valid.metadata, payment_id: "another-payment" } }, "identity"],
  ])("rejects %o", (patch, reason) => {
    expect(verifyGuardPayment({ ...valid, ...patch })).toEqual({ accepted: false, reason })
  })
})
