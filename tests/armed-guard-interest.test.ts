import { beforeEach, describe, expect, it, vi } from "vitest"

const { captureLead, getBrand } = vi.hoisted(() => ({
  captureLead: vi.fn(),
  getBrand: vi.fn(),
}))
vi.mock("@/app/(marketing)/actions", () => ({ captureLead }))
vi.mock("@/lib/brand/server", () => ({ getRequestBrandKey: getBrand }))

import { submitGuardInterest } from "@/app/(marketing)/armed-guard-interest/actions"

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
  })

  it("captures the interest as a staff-review lead with location and employer context", async () => {
    expect(await submitGuardInterest({}, request())).toEqual({ ok: true })
    const saved = captureLead.mock.calls[0][1] as FormData
    expect(saved.get("source")).toBe("armed_guard_interest")
    expect(saved.get("track")).toBe("non_resident")
    expect(saved.get("message")).toContain("staff review needed before enrollment and payment")
    expect(saved.get("message")).toContain("Employer: Example Security")
    expect(saved.get("message")).toContain("Pistol license: no")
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
