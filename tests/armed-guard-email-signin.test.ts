import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ generateLink: vi.fn(), sendEmail: vi.fn(), renderEmail: vi.fn() }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ auth: { admin: { generateLink: mocks.generateLink } } }) }))
vi.mock("@/lib/email", () => ({ EMAIL_ENABLED: true, sendEmail: mocks.sendEmail }))
vi.mock("@/lib/email/template", () => ({ renderEmail: mocks.renderEmail }))
vi.mock("@/lib/brand/origin", () => ({ brandUrl: (_brand: string, path: string) => `https://gunlicensenyc.com${path}` }))

import { sendGuardSignIn } from "@/lib/armed-guard/email-signin"

describe("guard email verification", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.generateLink.mockResolvedValue({ data: { properties: { hashed_token: "opaque-token", verification_type: "signup" } }, error: null })
    mocks.renderEmail.mockReturnValue({ html: "email", text: "email" })
    mocks.sendEmail.mockResolvedValue({ skipped: false, id: "email-id" })
  })

  it.each(["signup", "magiclink"])("uses Supabase's actual %s verification type", async (type) => {
    mocks.generateLink.mockResolvedValue({ data: { properties: { hashed_token: "opaque-token", verification_type: type } }, error: null })
    expect(await sendGuardSignIn("Guard@example.test")).toEqual({ ok: true })
    const options = mocks.renderEmail.mock.calls[0][0]
    const link = new URL(options.cta.url)
    expect(link.hostname).toBe("gunlicensenyc.com")
    expect(link.searchParams.get("type")).toBe(type)
    expect(link.searchParams.get("next")).toBe("/portal/armed-guard")
    expect(mocks.sendEmail.mock.calls[0][0].to).toBe("guard@example.test")
  })

  it("does not report success if email delivery is skipped or fails", async () => {
    mocks.sendEmail.mockResolvedValue({ skipped: true })
    expect(await sendGuardSignIn("guard@example.test")).toEqual({ ok: false })
  })

  it("rejects invalid addresses and unexpected token types", async () => {
    expect(await sendGuardSignIn("not-an-email")).toEqual({ ok: false })
    expect(mocks.generateLink).not.toHaveBeenCalled()
    mocks.generateLink.mockResolvedValue({ data: { properties: { hashed_token: "token", verification_type: "recovery" } }, error: null })
    expect(await sendGuardSignIn("guard@example.test")).toEqual({ ok: false })
    expect(mocks.sendEmail).not.toHaveBeenCalled()
  })
})
