import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ auth: vi.fn(), brand: vi.fn(), clientFrom: vi.fn(), adminFrom: vi.fn(), rateLimit: vi.fn(), rpc: vi.fn(), create: vi.fn(), redirect: vi.fn() }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth", () => ({ requireRole: mocks.auth }))
vi.mock("@/lib/brand/server", () => ({ getRequestBrandKey: mocks.brand }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: mocks.clientFrom }) }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: mocks.adminFrom, rpc: mocks.rpc }) }))
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }))
vi.mock("@/lib/onboarding", () => ({ ensureClientCaseForProfile: vi.fn() }))
vi.mock("@/lib/portal", () => ({ getMyCase: vi.fn() }))
vi.mock("@/lib/concierge/assign", () => ({ autoAssignConciergeAgent: vi.fn() }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/stripe", () => ({ getStripe: () => ({ checkout: { sessions: { create: mocks.create } } }) }))
vi.mock("@/lib/brand/origin", () => ({ brandUrl: (_brand: string, path: string) => `https://gunlicensenyc.com${path}` }))
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }))
import { previewGuardDiscount, startGuardCheckout } from "@/app/portal/armed-guard/actions"

function query(result: unknown) {
  const chain: Record<string, unknown> = {}
  for (const method of ["select", "eq", "is", "order", "limit", "update"]) chain[method] = () => chain
  chain.maybeSingle = async () => result
  chain.single = async () => result
  chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(resolve(result))
  return chain
}
const enrollment = { case_id: "case", client_id: "client", payment_id: "pay", status: "pending" }
const payment = { id: "pay", case_id: "case", client_id: "client", amount_cents: 100000, currency: "usd", package_key: "armed_guard", brand: "gln", status: "pending", stripe_session_id: null }
function form(code: string) { const f = new FormData(); f.set("discountCode", code); return f }

describe("armed guard discount preview", () => {
  let claimCount: number
  let ownClaim: boolean
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.GUARD_DISCOUNT_CODES_EXTRA = "TEST-PREVIEW-CODE:armed_guard:75000:1"
    delete process.env.GUARD_FULL_DISCOUNT_CODE
    claimCount = 0; ownClaim = false
    mocks.auth.mockResolvedValue({ userId: "user", email: "test@example.test" })
    mocks.brand.mockResolvedValue("gln")
    mocks.rateLimit.mockReturnValue(true)
    mocks.clientFrom.mockImplementation(() => query({ data: enrollment, error: null }))
    mocks.adminFrom.mockImplementation((table: string) => {
      if (table === "payments") return query({ data: payment, error: null })
      let countQuery = false
      const chain: Record<string, unknown> = {}
      chain.select = (_fields: string, options?: { head?: boolean }) => { countQuery = !!options?.head; return chain }
      chain.eq = () => chain
      chain.maybeSingle = async () => ({ data: ownClaim ? { case_id: "case" } : null, error: null })
      chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(resolve({ data: null, count: countQuery ? claimCount : null, error: null }))
      return chain
    })
    mocks.rpc.mockResolvedValue({ data: 75000, error: null })
    mocks.create.mockResolvedValue({ id: "cs_test", url: "https://checkout.stripe.test/session" })
    mocks.redirect.mockImplementation((url: string) => { throw Object.assign(new Error(url), { digest: "NEXT_REDIRECT" }) })
  })
  it("returns only a valid price and label without claiming", async () => {
    expect(await previewGuardDiscount({}, form("test-preview-code"))).toEqual({ ok: true, priceCents: 75000, label: "PREVIEW" })
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.rateLimit).toHaveBeenCalledWith("guard-discount:user", 8)
  })
  it("rejects invalid and exhausted codes and allows the original case to retry", async () => {
    expect((await previewGuardDiscount({}, form("wrong"))).error).toContain("isn't valid")
    claimCount = 1
    expect((await previewGuardDiscount({}, form("TEST-PREVIEW-CODE"))).error).toContain("already been used")
    ownClaim = true
    expect((await previewGuardDiscount({}, form("TEST-PREVIEW-CODE"))).ok).toBe(true)
  })
  it("shares the checkout rate limit and fails closed on errors", async () => {
    mocks.rateLimit.mockReturnValue(false)
    expect((await previewGuardDiscount({}, form("TEST-PREVIEW-CODE"))).error).toContain("Too many")
    expect((await startGuardCheckout({}, form("TEST-PREVIEW-CODE"))).error).toContain("Too many")
    expect(mocks.rateLimit).toHaveBeenCalledTimes(2)
    expect(mocks.rateLimit).toHaveBeenNthCalledWith(2, "guard-discount:user", 8)
  })
  it("rejects paid, review, wrong-brand and missing enrollment", async () => {
    for (const row of [{ ...enrollment, status: "paid" }, { ...enrollment, status: "review" }, null]) {
      mocks.clientFrom.mockReturnValue(query({ data: row, error: null }))
      expect((await previewGuardDiscount({}, form("TEST-PREVIEW-CODE"))).ok).toBeUndefined()
    }
    mocks.brand.mockResolvedValue("fl")
    expect((await previewGuardDiscount({}, form("TEST-PREVIEW-CODE"))).ok).toBeUndefined()
  })
  it("uses the previewed price for Stripe after the atomic reservation", async () => {
    expect((await previewGuardDiscount({}, form("TEST-PREVIEW-CODE"))).priceCents).toBe(75000)
    await expect(startGuardCheckout({}, form("TEST-PREVIEW-CODE"))).rejects.toThrow("https://checkout.stripe.test/session")
    expect(mocks.rpc).toHaveBeenCalledWith("reserve_guard_checkout", expect.objectContaining({ p_price_cents: 75000 }))
    expect(mocks.create.mock.calls[0][0].line_items[0].price_data.unit_amount).toBe(75000)
  })
  it("previews and redeems a zero-dollar guard-only code without calling Stripe", async () => {
    process.env.GUARD_FULL_DISCOUNT_CODE = "TEST-FULL-GUARD"
    expect((await previewGuardDiscount({}, form("TEST-FULL-GUARD"))).priceCents).toBe(0)
    mocks.rpc.mockResolvedValue({ data: "enrollment", error: null })
    await expect(startGuardCheckout({}, form("TEST-FULL-GUARD"))).rejects.toThrow("/portal/armed-guard")
    expect(mocks.rpc).toHaveBeenCalledWith("redeem_guard_full_discount", expect.objectContaining({ p_payment_id: "pay", p_profile_id: "user" }))
    expect(mocks.create).not.toHaveBeenCalled()
    delete process.env.GUARD_FULL_DISCOUNT_CODE
  })
})
