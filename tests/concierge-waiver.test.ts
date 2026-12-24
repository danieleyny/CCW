import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(), insert: vi.fn(), updateEq: vi.fn(), log: vi.fn(), assign: vi.fn(),
}))
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("next/navigation", () => ({ redirect: vi.fn((path: string) => { throw new Error(`redirect:${path}`) }) }))
vi.mock("@/lib/auth", () => ({ requireRole: vi.fn(async () => ({ userId: "user-1" })) }))
vi.mock("@/lib/portal", () => ({ getMyCase: vi.fn(async () => ({ id: "case-1", client_id: "client-1", brand: "gln", application_type: "concealed_carry" })) }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({
  rpc: mocks.rpc,
  from: (table: string) => table === "payments" ? { insert: mocks.insert } : { update: () => ({ eq: mocks.updateEq }) },
}) }))
vi.mock("@/lib/activity", () => ({ logActivity: mocks.log }))
vi.mock("@/lib/rate-limit", () => ({ rateLimit: vi.fn(async () => true), clientIpFrom: () => "test" }))
vi.mock("@/lib/packages", () => ({ hasPaidPackage: vi.fn(async () => false) }))
vi.mock("@/lib/concierge/assign", () => ({ autoAssignConciergeAgent: mocks.assign }))
vi.mock("@/app/portal/enroll/actions", () => ({ startCheckout: vi.fn() }))

import { redeemAccessCode } from "@/app/portal/choose-path/actions"

function form() {
  const data = new FormData()
  data.set("packageKey", "full_concierge")
  data.set("code", "LOCAL-CONCIERGE-TEST")
  return data
}

describe("one-use concierge waiver", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.CONCIERGE_FULL_WAIVER_CODE = "LOCAL-CONCIERGE-TEST"
    mocks.insert.mockResolvedValue({ error: null })
    mocks.updateEq.mockResolvedValue({ error: null })
  })
  afterEach(() => { delete process.env.CONCIERGE_FULL_WAIVER_CODE })

  it("claims once and records a $0 full concierge payment", async () => {
    mocks.rpc.mockResolvedValue({ data: "claimed", error: null })
    await expect(redeemAccessCode({}, form())).rejects.toThrow("redirect:/portal/concierge")
    expect(mocks.rpc).toHaveBeenCalledWith("claim_promo_code", expect.objectContaining({ p_case_id: "case-1", p_client_id: "client-1", p_max_uses: 1 }))
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ case_id: "case-1", amount_cents: 0, status: "paid", package_key: "full_concierge" }))
  })

  it("does not grant access when another case already claimed it", async () => {
    mocks.rpc.mockResolvedValue({ data: "exhausted", error: null })
    expect(await redeemAccessCode({}, form())).toEqual({ error: "This code has already been used." })
    expect(mocks.insert).not.toHaveBeenCalled()
  })

  it("fails closed if the claim cannot be verified", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "unavailable" } })
    expect(await redeemAccessCode({}, form())).toEqual({ error: "Couldn't apply that code. Try again." })
    expect(mocks.insert).not.toHaveBeenCalled()
  })
})
