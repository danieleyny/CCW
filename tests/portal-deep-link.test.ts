import { describe, expect, it } from "vitest"
import { resolveDeepLinkId } from "@/components/portal/concierge/deep-link-highlight"

describe("portal deep-link targeting", () => {
  it("uses a hash target when one is present", () => {
    expect(resolveDeepLinkId("#FAM-01", "?focus=history")).toBe("FAM-01")
  })

  it("falls back to a focus query that survives authentication", () => {
    expect(resolveDeepLinkId("", "?focus=history")).toBe("history")
    expect(resolveDeepLinkId("", "?focus=REL-01")).toBe("REL-01")
  })

  it("returns null when no target was requested", () => {
    expect(resolveDeepLinkId("", "?tab=references")).toBeNull()
  })
})
