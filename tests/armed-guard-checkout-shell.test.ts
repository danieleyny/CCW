import { describe, expect, it } from "vitest"
import { guardCheckoutRedirect } from "@/lib/armed-guard/checkout-routing"

describe("unpaid guard portal navigation", () => {
  it("routes the unpaid applicant to checkout", () => {
    expect(guardCheckoutRedirect("/portal/checklist", true)).toBe("/portal/armed-guard")
    expect(guardCheckoutRedirect("/portal", true)).toBe("/portal/armed-guard")
  })
  it("leaves support, profile, privacy and checkout reachable", () => {
    for (const path of ["/portal/armed-guard", "/portal/privacy", "/portal/profile", "/portal/messages", "/portal/messages/thread"]) {
      expect(guardCheckoutRedirect(path, true)).toBeNull()
    }
    expect(guardCheckoutRedirect("/portal/messages-impostor", true)).toBe("/portal/armed-guard")
  })
  it("does not gate paid users or external paths", () => {
    expect(guardCheckoutRedirect("/portal/checklist", false)).toBeNull()
    expect(guardCheckoutRedirect("/contact", true)).toBeNull()
  })
})
