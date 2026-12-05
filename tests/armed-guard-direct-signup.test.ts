import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ signUp: vi.fn(), provision: vi.fn(), redirect: vi.fn() }))
vi.mock("server-only", () => ({}))
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": `test-${Math.random()}` }) }))
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }))
vi.mock("@/lib/brand/server", () => ({ getRequestBrandKey: async () => "gln" }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { signUp: mocks.signUp } }) }))
vi.mock("@/lib/armed-guard/direct-enrollment", () => ({ provisionDirectGuard: mocks.provision }))
vi.mock("@/app/(marketing)/actions", () => ({ captureLead: vi.fn() }))
vi.mock("@/lib/armed-guard/email-signin", () => ({ sendGuardSignIn: vi.fn() }))

import { createGuardAccount } from "@/app/(marketing)/armed-guard-interest/actions"

function input(password = "safe-test-password", confirmation = password) {
  const form = new FormData()
  form.set("email", "test@example.test")
  form.set("password", password)
  form.set("confirmPassword", confirmation)
  return form
}

describe("armed guard password signup", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    const user = { id: "new-user", email: "test@example.test", identities: [{ id: "identity" }] }
    mocks.signUp.mockResolvedValue({ data: { user, session: { user } }, error: null })
    mocks.provision.mockResolvedValue(undefined)
    mocks.redirect.mockImplementation((url: string) => { throw new Error(`redirect:${url}`) })
  })
  it("creates a password account and provisions the guard path without an email link", async () => {
    await expect(createGuardAccount({}, input())).rejects.toThrow("redirect:/portal/armed-guard")
    expect(mocks.signUp).toHaveBeenCalledWith(expect.objectContaining({ email: "test@example.test", password: "safe-test-password" }))
    expect(mocks.provision).toHaveBeenCalledWith("new-user", "test@example.test")
  })
  it("rejects mismatched passwords before account creation", async () => {
    expect((await createGuardAccount({}, input("safe-test-password", "different-password"))).error).toMatch(/don't match/)
    expect(mocks.signUp).not.toHaveBeenCalled()
  })
  it("never provisions when no authenticated session is returned", async () => {
    mocks.signUp.mockResolvedValue({ data: { user: { id: "user", email: "test@example.test" }, session: null }, error: null })
    expect((await createGuardAccount({}, input())).error).toMatch(/couldn't complete/)
    expect(mocks.provision).not.toHaveBeenCalled()
  })
  it("does not change an existing user's password", async () => {
    mocks.signUp.mockResolvedValue({ data: { user: null, session: null }, error: { message: "already registered" } })
    expect((await createGuardAccount({}, input())).error).toMatch(/sign in/)
    expect(mocks.provision).not.toHaveBeenCalled()
  })
})
