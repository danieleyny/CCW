import { describe, expect, it } from "vitest"
import { intakeAnalyticsPath } from "@/lib/armed-guard/intake-analytics"

describe("intake analytics path", () => {
  it("never reports an unresolved guard intake as ordinary concealed carry", () => {
    expect(intakeAnalyticsPath({ residence: "nyc" }, true, "sponsored_unresolved")).toBe("armed_guard_unresolved")
    expect(intakeAnalyticsPath({ residence: "non_resident" }, true, null)).toBe("armed_guard_unresolved")
  })
  it("reports resolved guard paths and keeps civilian paths unchanged", () => {
    expect(intakeAnalyticsPath({ residence: "nyc" }, true, "carry_guard")).toBe("carry_guard")
    expect(intakeAnalyticsPath({ residence: "non_resident" }, true, "special_carry_guard")).toBe("special_carry_guard")
    expect(intakeAnalyticsPath({ residence: "nyc", licenseType: "premises" }, false, null)).toBe("premises")
    expect(intakeAnalyticsPath({ residence: "nyc" }, false, null)).toBe("concealed_carry")
  })
})
