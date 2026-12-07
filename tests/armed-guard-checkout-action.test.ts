import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), brand: vi.fn(), clientFrom: vi.fn(), adminFrom: vi.fn(),
  create: vi.fn(), retrieve: vi.fn(), expire: vi.fn(), redirect: vi.fn(), rpc: vi.fn(),
}))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth", () => ({ requireRole: mocks.auth }))
vi.mock("@/lib/brand/server", () => ({ getRequestBrandKey: mocks.brand }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: mocks.clientFrom }) }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: mocks.adminFrom, rpc: mocks.rpc }) }))
vi.mock("@/lib/onboarding", () => ({ ensureClientCaseForProfile: vi.fn() }))
vi.mock("@/lib/portal", () => ({ getMyCase: vi.fn() }))
vi.mock("@/lib/stripe", () => ({ getStripe: () => ({ checkout: { sessions: { create: mocks.create, retrieve: mocks.retrieve, expire: mocks.expire } } }) }))
vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => true }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/brand/origin", () => ({ brandUrl: (_brand: string, path: string) => `https://gunlicensenyc.com${path}` }))
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }))
import { restartGuardCheckout, startGuardCheckout } from "@/app/portal/armed-guard/actions"

function query(result: unknown) {
  const chain: Record<string, unknown> = {}
  for (const method of ["select", "eq", "is", "order", "limit", "update"]) chain[method] = () => chain
  chain.maybeSingle = async () => result
  chain.single = async () => result
  chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(resolve(result))
  return chain
}

const enrollment = { id: "enr", case_id: "case", client_id: "client", payment_id: "pay", status: "pending" }
const payment = { id: "pay", case_id: "case", client_id: "client", amount_cents: 100000,
  currency: "usd", package_key: "armed_guard", brand: "gln", status: "pending", stripe_session_id: null, updated_at: "generation-1" }

describe("guard checkout action", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.auth.mockResolvedValue({ userId: "user", email: "test@example.test" })
    mocks.brand.mockResolvedValue("gln")
    mocks.clientFrom.mockReturnValue(query({ data: enrollment, error: null }))
    let calls = 0
    mocks.adminFrom.mockImplementation((table: string) => {
      if (table === "payments") return query({ data: calls++ === 0 ? payment : { stripe_session_id: "cs_test" }, error: null })
      return query({ data: null, error: null })
    })
    mocks.create.mockResolvedValue({ id: "cs_test", url: "https://checkout.stripe.test/session" })
    mocks.rpc.mockResolvedValue({ data: 100000, error: null })
    mocks.redirect.mockImplementation((url: string) => { throw Object.assign(new Error(url), { digest: "NEXT_REDIRECT" }) })
    delete process.env.DISCOUNT_CODES_EXTRA
    delete process.env.ARMED_GUARD_TEST_ONLY
    delete process.env.GUARD_QA_CHECKOUT_CODE
  })

  it("creates a $1,000 hosted checkout tied to the authenticated case with an idempotency key", async () => {
    await expect(startGuardCheckout({}, new FormData())).rejects.toThrow("https://checkout.stripe.test/session")
    const [payload, options] = mocks.create.mock.calls[0]
    expect(payload.line_items[0].price_data.unit_amount).toBe(100000)
    expect(payload.metadata).toEqual({ payment_id: "pay", case_id: "case", client_id: "client", package_key: "armed_guard", brand: "gln" })
    expect(options.idempotencyKey).toBe("armed_guard_pay_generation-1")
    expect(payload.payment_method_types).toBeUndefined()
  })

  it("does not start another checkout when a previous payment is processing", async () => {
    mocks.adminFrom.mockImplementation((table: string) => table === "payments"
      ? query({ data: { ...payment, stripe_session_id: "cs_existing" }, error: null }) : query({ data: null, error: null }))
    mocks.retrieve.mockResolvedValue({ status: "complete", payment_status: "unpaid" })
    expect((await startGuardCheckout({}, new FormData())).error).toContain("processing")
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it("expires an unpaid checkout before resetting its reservation", async () => {
    mocks.clientFrom.mockReturnValue(query({ data: { ...enrollment, status: "checkout_started", discount_code_fingerprint: null }, error: null }))
    mocks.adminFrom.mockReturnValue(query({ data: { ...payment, stripe_session_id: "cs_existing" }, error: null }))
    mocks.retrieve.mockResolvedValue({ id: "cs_existing", status: "open", payment_status: "unpaid" })
    mocks.expire.mockResolvedValue({ id: "cs_existing", status: "expired", payment_status: "unpaid" })
    mocks.rpc.mockResolvedValue({ data: true, error: null })
    expect(await restartGuardCheckout()).toEqual({ ok: true })
    expect(mocks.expire).toHaveBeenCalledWith("cs_existing")
    expect(mocks.rpc).toHaveBeenCalledWith("reset_undiscounted_guard_checkout", {
      p_payment_id: "pay", p_profile_id: "user", p_expected_session_id: "cs_existing",
    })
    expect(mocks.expire.mock.invocationCallOrder[0]).toBeLessThan(mocks.rpc.mock.invocationCallOrder[0])
  })

  it("never resets a completed or processing Stripe checkout", async () => {
    mocks.clientFrom.mockReturnValue(query({ data: { ...enrollment, status: "checkout_started", discount_code_fingerprint: null }, error: null }))
    mocks.adminFrom.mockReturnValue(query({ data: { ...payment, stripe_session_id: "cs_existing" }, error: null }))
    mocks.retrieve.mockResolvedValue({ id: "cs_existing", status: "complete", payment_status: "unpaid" })
    expect((await restartGuardCheckout()).error).toContain("processing")
    expect(mocks.expire).not.toHaveBeenCalled()
    expect(mocks.rpc).not.toHaveBeenCalled()
  })

  it("does not alter an existing discount reservation", async () => {
    mocks.clientFrom.mockReturnValue(query({ data: { ...enrollment, status: "checkout_started", discount_code_fingerprint: "reserved" }, error: null }))
    expect((await restartGuardCheckout()).error).toContain("review")
    expect(mocks.retrieve).not.toHaveBeenCalled()
    expect(mocks.rpc).not.toHaveBeenCalled()
  })

  it("returns already-paid enrollments through the verified intake transition", async () => {
    mocks.adminFrom.mockReturnValue(query({ data: { ...payment, status: "paid" }, error: null }))
    await expect(startGuardCheckout({}, new FormData())).rejects.toThrow("/portal/armed-guard?checkout=return")
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it("refuses a price mismatch instead of taking payment", async () => {
    mocks.adminFrom.mockReturnValue(query({ data: { ...payment, amount_cents: 1 }, error: null }))
    expect((await startGuardCheckout({}, new FormData())).error).toContain("review")
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it("reserves a guard-only discount before creating a 50-cent session", async () => {
    process.env.DISCOUNT_CODES_EXTRA = "TEST-GUARD-UNIT:armed_guard:50:1"
    mocks.rpc.mockResolvedValue({ data: 50, error: null })
    const form = new FormData()
    form.set("discountCode", "TEST-GUARD-UNIT")
    await expect(startGuardCheckout({}, form)).rejects.toThrow("https://checkout.stripe.test/session")
    expect(mocks.rpc).toHaveBeenCalledWith("reserve_guard_checkout", expect.objectContaining({
      p_payment_id: "pay", p_profile_id: "user", p_price_cents: 50, p_max_uses: 1,
    }))
    expect(mocks.create.mock.calls[0][0].line_items[0].price_data.unit_amount).toBe(50)
    delete process.env.DISCOUNT_CODES_EXTRA
  })

  it("does not send an invalid code to Stripe or reserve a payment", async () => {
    const form = new FormData()
    form.set("discountCode", "NOT-A-REAL-CODE")
    expect((await startGuardCheckout({}, form)).error).toContain("isn't valid")
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it("requires a code when checkout is in limited test mode", async () => {
    process.env.ARMED_GUARD_TEST_ONLY = "true"
    expect((await startGuardCheckout({}, new FormData())).error).toContain("requires the test code")
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.create).not.toHaveBeenCalled()
    delete process.env.ARMED_GUARD_TEST_ONLY
  })

  it("marks the one-use 50-cent QA case as demo before opening Stripe", async () => {
    process.env.ARMED_GUARD_TEST_ONLY = "true"
    process.env.GUARD_QA_CHECKOUT_CODE = "QA-ONLY-CODE"
    let calls = 0
    mocks.adminFrom.mockImplementation((table: string) => {
      if (table === "payments") return query({ data: calls++ === 0 ? payment : { stripe_session_id: "cs_test" }, error: null })
      if (table === "cases") return query({ data: { id: "case" }, error: null })
      return query({ data: null, error: null })
    })
    mocks.rpc.mockResolvedValue({ data: 50, error: null })
    const form = new FormData()
    form.set("discountCode", "QA-ONLY-CODE")
    await expect(startGuardCheckout({}, form)).rejects.toThrow("https://checkout.stripe.test/session")
    expect(mocks.adminFrom).toHaveBeenCalledWith("cases")
    expect(mocks.create.mock.calls[0][0].line_items[0].price_data.unit_amount).toBe(50)
    delete process.env.ARMED_GUARD_TEST_ONLY
    delete process.env.GUARD_QA_CHECKOUT_CODE
  })
})
