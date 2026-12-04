import { beforeEach, describe, expect, it, vi } from "vitest"

const { captureLead, getBrand, sendGuardSignIn } = vi.hoisted(() => ({
  captureLead: vi.fn(),
  getBrand: vi.fn(),
  sendGuardSignIn: vi.fn(),
}))
vi.mock("@/app/(marketing)/actions", () => ({ captureLead }))
vi.mock("@/lib/brand/server", () => ({ getRequestBrandKey: getBrand }))
vi.mock("@/lib/armed-guard/email-signin", () => ({ sendGuardSignIn }))
vi.mock("@/lib/rate-limit", () => ({ rateLimit: () => true, clientIpFrom: () => "local-test" }))
vi.mock("next/headers", () => ({ headers: async () => new Headers() }))

import { resendGuardSignIn, submitGuardInterest } from "@/app/(marketing)/armed-guard-interest/actions"

function request() {
  const data = new FormData()
  for (const [key, value] of Object.entries({
    name: "Example Guard", email: "guard@example.test", phone: "2125550101",
    residence: "ny_outside", employer: "Example Security", employerSupport: "unsure",
    guardRegistration: "yes", pistolLicense: "no",
  })) data.set(key, value)
  return data
}

describe("armed guard interest", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getBrand.mockResolvedValue("gln")
    captureLead.mockResolvedValue({ ok: true })
    sendGuardSignIn.mockResolvedValue({ ok: true })
  })

  it("captures the interest as a staff-review lead with location and employer context", async () => {
    expect(await submitGuardInterest({}, request())).toEqual({ ok: true, signinSent: true })
    const saved = captureLead.mock.calls[0][1] as FormData
    expect(saved.get("source")).toBe("armed_guard_interest")
    expect(saved.get("track")).toBe("non_resident")
    expect(saved.get("message")).toContain("review employer sponsorship")
    expect(saved.get("message")).toContain("Employer: Example Security")
    expect(saved.get("message")).toContain("Pistol license: no")
    expect(sendGuardSignIn).toHaveBeenCalledWith("guard@example.test")
  })

  it("keeps the lead while telling the applicant if a sign-in email could not be sent", async () => {
    sendGuardSignIn.mockResolvedValue({ ok: false })
    expect(await submitGuardInterest({}, request())).toEqual({ ok: true, signinSent: false })
  })

  it("normalizes the email for exact lead matching", async () => {
    const input = request()
    input.set("email", "Guard_Name@Example.Test")
    await submitGuardInterest({}, input)
    const saved = captureLead.mock.calls[0][1] as FormData
    expect(saved.get("email")).toBe("guard_name@example.test")
  })

  it("sends returning applicants a fresh secure sign-in link without creating another lead", async () => {
    const input = new FormData()
    input.set("email", "Guard_Name@Example.Test")
    expect(await resendGuardSignIn({}, input)).toEqual({ ok: true, signinSent: true })
    expect(sendGuardSignIn).toHaveBeenCalledWith("guard_name@example.test")
    expect(captureLead).not.toHaveBeenCalled()
  })

  it("rejects invalid submissions and submissions on the other brand", async () => {
    const input = request()
    input.set("email", "invalid")
    expect((await submitGuardInterest({}, input)).error).toBeTruthy()
    getBrand.mockResolvedValue("fl")
    expect((await submitGuardInterest({}, request())).error).toBeTruthy()
    expect(captureLead).not.toHaveBeenCalled()
  })
})
