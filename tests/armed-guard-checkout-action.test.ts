import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), brand: vi.fn(), clientFrom: vi.fn(), adminFrom: vi.fn(),
  create: vi.fn(), retrieve: vi.fn(), redirect: vi.fn(),
}))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth", () => ({ requireRole: mocks.auth }))
vi.mock("@/lib/brand/server", () => ({ getRequestBrandKey: mocks.brand }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: mocks.clientFrom }) }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: mocks.adminFrom }) }))
vi.mock("@/lib/onboarding", () => ({ ensureClientCaseForProfile: vi.fn() }))
vi.mock("@/lib/portal", () => ({ getMyCase: vi.fn() }))
vi.mock("@/lib/stripe", () => ({ getStripe: () => ({ checkout: { sessions: { create: mocks.create, retrieve: mocks.retrieve } } }) }))
vi.mock("@/lib/brand/origin", () => ({ brandUrl: (_brand: string, path: string) => `https://gunlicensenyc.com${path}` }))
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }))
import { startGuardCheckout } from "@/app/portal/armed-guard/actions"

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
  currency: "usd", package_key: "armed_guard", brand: "gln", status: "pending", stripe_session_id: null }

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
    mocks.redirect.mockImplementation((url: string) => { throw Object.assign(new Error(url), { digest: "NEXT_REDIRECT" }) })
  })

  it("creates a $1,000 hosted checkout tied to the authenticated case with an idempotency key", async () => {
    await expect(startGuardCheckout({})).rejects.toThrow("https://checkout.stripe.test/session")
    const [payload, options] = mocks.create.mock.calls[0]
    expect(payload.line_items[0].price_data.unit_amount).toBe(100000)
    expect(payload.metadata).toEqual({ payment_id: "pay", case_id: "case", client_id: "client", package_key: "armed_guard", brand: "gln" })
    expect(options.idempotencyKey).toBe("armed_guard_pay_initial")
    expect(payload.payment_method_types).toBeUndefined()
  })

  it("does not start another checkout when a previous payment is processing", async () => {
    mocks.adminFrom.mockImplementation((table: string) => table === "payments"
      ? query({ data: { ...payment, stripe_session_id: "cs_existing" }, error: null }) : query({ data: null, error: null }))
    mocks.retrieve.mockResolvedValue({ status: "complete", payment_status: "unpaid" })
    expect((await startGuardCheckout({})).error).toContain("processing")
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it("refuses a price mismatch instead of taking payment", async () => {
    mocks.adminFrom.mockReturnValue(query({ data: { ...payment, amount_cents: 1 }, error: null }))
    expect((await startGuardCheckout({})).error).toContain("review")
    expect(mocks.create).not.toHaveBeenCalled()
  })
})
