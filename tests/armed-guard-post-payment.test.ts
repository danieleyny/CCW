import { describe, expect, it } from "vitest"
import { shouldOpenGuardIntake } from "@/lib/armed-guard/post-payment"

describe("armed guard payment return", () => {
  const verified = { checkout: "return", accessVerified: true, intakeComplete: false, intakeAvailable: true }
  it("opens incomplete intake after verified payment", () => {
    expect(shouldOpenGuardIntake(verified)).toBe(true)
  })
  it("never treats a return URL as proof of payment", () => {
    expect(shouldOpenGuardIntake({ ...verified, accessVerified: false })).toBe(false)
  })
  it("keeps the workspace accessible for normal visits and completed intakes", () => {
    expect(shouldOpenGuardIntake({ ...verified, checkout: undefined })).toBe(false)
    expect(shouldOpenGuardIntake({ ...verified, checkout: "canceled" })).toBe(false)
    expect(shouldOpenGuardIntake({ ...verified, intakeComplete: true })).toBe(false)
  })
  it("does not assume an intake state when it cannot be loaded", () => {
    expect(shouldOpenGuardIntake({ ...verified, intakeAvailable: false })).toBe(false)
  })
})
