/** Coming back from Stripe: only a paid session for this same case counts as paid. */
import { beforeEach, expect, it, vi } from "vitest"

const retrieve = vi.hoisted(() => vi.fn())
vi.mock("server-only", () => ({}))
vi.mock("@/lib/stripe", () => ({ getStripe: () => ({ checkout: { sessions: { retrieve } } }) }))
import { paidAtStripe } from "@/lib/portal/checkout-return"

beforeEach(() => retrieve.mockReset())

it("recognises a payment the webhook has not recorded yet", async () => {
  retrieve.mockResolvedValue({ metadata: { case_id: "case-1" }, payment_status: "paid" })
  expect(await paidAtStripe("case-1", ["cs_1", null, "cs_1"])).toBe(true)
  expect(retrieve).toHaveBeenCalledTimes(1)
})

it("refuses an unpaid session, someone else's session, and a failed lookup", async () => {
  retrieve.mockResolvedValueOnce({ metadata: { case_id: "case-1" }, payment_status: "unpaid" })
  expect(await paidAtStripe("case-1", ["cs_1"])).toBe(false)
  retrieve.mockResolvedValueOnce({ metadata: { case_id: "case-2" }, payment_status: "paid" })
  expect(await paidAtStripe("case-1", ["cs_1"])).toBe(false)
  retrieve.mockRejectedValueOnce(new Error("offline"))
  expect(await paidAtStripe("case-1", ["cs_1"])).toBe(false)
  expect(await paidAtStripe("case-1", ["made-up"])).toBe(false)
})
