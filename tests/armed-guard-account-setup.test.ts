import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(), getClaims: vi.fn(), updateUser: vi.fn(), from: vi.fn(),
  rpc: vi.fn(), ensure: vi.fn(), getCase: vi.fn(), redirect: vi.fn(),
}))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth", () => ({ requireRole: async () => ({ userId: "user", profile: {} }) }))
vi.mock("@/lib/brand/server", () => ({ getRequestBrandKey: async () => "gln" }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({
  auth: { getUser: mocks.getUser, getClaims: mocks.getClaims, updateUser: mocks.updateUser },
}) }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: mocks.from, rpc: mocks.rpc }) }))
vi.mock("@/lib/onboarding", () => ({ ensureClientCaseForProfile: mocks.ensure }))
vi.mock("@/lib/portal", () => ({ getMyCase: mocks.getCase }))
vi.mock("@/lib/stripe", () => ({ getStripe: () => null }))
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }))

import { prepareGuardEnrollment } from "@/app/portal/armed-guard/actions"

function form(password = "test-password") {
  const result = new FormData()
  result.set("fullName", "Guard Example")
  result.set("password", password)
  return result
}

describe("guard account setup", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getUser.mockResolvedValue({ data: { user: { id: "user", email: "guard@example.test", phone: "" } } })
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user", amr: [{ method: "otp", timestamp: Math.floor(Date.now() / 1000) }] } } })
    mocks.updateUser.mockResolvedValue({ error: null })
    const query = { select: () => query, eq: () => query, not: () => query, limit: async () => ({ data: [] }) }
    mocks.from.mockReturnValue(query)
    mocks.ensure.mockResolvedValue({})
    mocks.getCase.mockResolvedValue({ id: "case", brand: "gln" })
    mocks.rpc.mockResolvedValue({ error: null })
    mocks.redirect.mockImplementation((url: string) => { throw new Error(`redirect:${url}`) })
  })

  it("sets a password and creates a guard enrollment without eligibility questions", async () => {
    await expect(prepareGuardEnrollment({}, form())).rejects.toThrow("redirect:/portal/armed-guard")
    expect(mocks.updateUser).toHaveBeenCalledWith({ password: "test-password" })
    expect(mocks.rpc).toHaveBeenCalledWith("create_guard_enrollment", expect.objectContaining({
      p_profile_id: "user", p_case_id: "case", p_employer_name: null, p_residence: null,
      p_employer_support: "unsure", p_guard_registration: "unsure", p_pistol_license: "unsure",
    }))
  })

  it("cannot set a password or claim a lead without a recent email verification", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user", amr: [{ method: "password", timestamp: Math.floor(Date.now() / 1000) }] } } })
    expect((await prepareGuardEnrollment({}, form())).error).toMatch(/sign-in link/)
    expect(mocks.updateUser).not.toHaveBeenCalled()
    expect(mocks.ensure).not.toHaveBeenCalled()
  })

  it("rejects a short password before updating anything", async () => {
    expect((await prepareGuardEnrollment({}, form("short"))).error).toMatch(/8 characters/)
    expect(mocks.updateUser).not.toHaveBeenCalled()
  })
})
